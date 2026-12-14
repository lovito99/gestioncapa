import { inyectarConLegal } from "../legalFixtures.js";
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { sembrarUsuarios } from "../../src/seeds/usuariosSemilla.js";
import { emitirTokenQr, reloj } from "../../src/services/qr/qrToken.js";
import { pool } from "../../src/shared/database.js";
import { migrar } from "../../src/shared/migraciones.js";
import { redis } from "../../src/shared/redis.js";
import { carreraDeAsistencia, esperarBloqueadas, exigirEntornoAsistencia, marcasDeAsistencia } from "./asistenciaFixtures.js";

// Requiere NODE_ENV=test y Postgres/Redis desechables; nunca la BD habitual.
const CUENTAS = {
  coordinadora: "ana.torres@cpppregion-cusco.com",
  carlos: "carlos.mendoza@cpppregion-cusco.com",
  maria: "maria.quispe@demo.cpppregion-cusco.com",
  luz: "luz.apaza@demo.cpppregion-cusco.com"
} as const;
type Cuenta = keyof typeof CUENTAS;

const sesiones = new Map<Cuenta, { token: string; id: string }>();
const clases = { principal: "", cancelada: "", lista: "" };
const clasesCreadas: string[] = [];
let app: FastifyInstance;
const relojReal = reloj.ahora;

const llamar = (cuenta: Cuenta, method: "GET" | "POST", url: string, payload?: object) =>
  inyectarConLegal(app, {
    method,
    url,
    headers: { authorization: `Bearer ${sesiones.get(cuenta)!.token}` },
    ...(payload ? { payload } : {})
  });

const marcar = (cuenta: Cuenta, cuerpo: object) => llamar(cuenta, "POST", "/api/asistencia/marcar", cuerpo);
const tokenVigente = (claseId: string) => emitirTokenQr(claseId, Date.now(), env.QR_SECRET).token;

async function registros(claseId: string) {
  const resultado = await pool.query<{ user_id: string; created_by: string; timestamp_lima: string }>(
    "select user_id::text, created_by::text, timestamp_lima::text from attendances where class_id = $1",
    [claseId]
  );
  return resultado.rows;
}

async function crearClase(nombre: string, horaInicio: string, inscritas: Cuenta[]) {
  const creada = await llamar("coordinadora", "POST", "/api/clases", {
    nombre,
    instructorId: sesiones.get("carlos")!.id,
    fecha: "2031-08-04",
    horaInicio,
    horaFin: `${String(Number(horaInicio.slice(0, 2)) + 1).padStart(2, "0")}:00`,
    lugar: "Sala"
  });
  assert.equal(creada.statusCode, 201, creada.body);
  const id = creada.json().id as string;
  clasesCreadas.push(id);
  for (const cuenta of inscritas) {
    const inscripcion = await llamar("coordinadora", "POST", `/api/clases/${id}/inscritos`, { email: CUENTAS[cuenta] });
    assert.equal(inscripcion.statusCode, 201, inscripcion.body);
  }
  return id;
}

describe("Característica: Registrar y consultar asistencia", () => {
  before(async () => {
    exigirEntornoAsistencia();
    await migrar(pool);
    await sembrarUsuarios();
    app = await buildApp();

    for (const [cuenta, email] of Object.entries(CUENTAS)) {
      const sesion = (await inyectarConLegal(app, { method: "POST", url: "/api/auth/login", payload: { email, password: "demo123" } })).json();
      sesiones.set(cuenta as Cuenta, { token: sesion.token, id: sesion.usuario.id });
    }

    clases.principal = await crearClase("ASI Principal", "08:00", ["maria"]);
    clases.cancelada = await crearClase("ASI Cancelada", "10:00", ["maria"]);
    clases.lista = await crearClase("ASI Lista", "12:00", ["maria", "luz"]);
    await llamar("coordinadora", "POST", `/api/clases/${clases.cancelada}/cancelar`);
  });

  beforeEach(async () => {
    await pool.query("delete from attendances where class_id = any($1)", [Object.values(clases)]);
  });

  afterEach(() => {
    reloj.ahora = relojReal;
  });

  after(async () => {
    try {
      if (clasesCreadas.length) await pool.query("delete from classes where id=any($1::bigint[])", [clasesCreadas]);
    } finally {
      try { await app?.close(); } finally { await pool.end(); redis.disconnect(); }
    }
  });

  test("MAR-01: Dado un QR vigente, cuando María lo envía, entonces 201 con actor y hora de Lima", async () => {
    const respuesta = await marcar("maria", { token: tokenVigente(clases.principal), claseId: clases.principal });

    assert.equal(respuesta.statusCode, 201, respuesta.body);
    assert.deepEqual(respuesta.json().clase, { id: clases.principal, nombre: "ASI Principal" });
    assert.match(respuesta.json().horaRegistro, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-05:00$/);
    const [registro, ...otros] = await registros(clases.principal);
    assert.equal(otros.length, 0);
    assert.equal(registro?.user_id, sesiones.get("maria")!.id);
    assert.equal(registro?.created_by, sesiones.get("maria")!.id);
    assert.ok(Math.abs(Date.parse(respuesta.json().horaRegistro) - Date.now()) < 60_000);
  });

  test("MAR-02: Dado una asistencia registrada, cuando se repite, entonces 409 con la hora y un solo registro", async () => {
    const primera = await marcar("maria", { token: tokenVigente(clases.principal) });
    const repetida = await marcar("maria", { token: tokenVigente(clases.principal) });

    assert.equal(repetida.statusCode, 409);
    assert.equal(repetida.json().code, "ASISTENCIA_YA_REGISTRADA");
    const hora = primera.json().horaRegistro.slice(11, 16);
    assert.match(repetida.json().message, new RegExp(`ya estaba registrada a las ${hora}`));
    assert.equal((await registros(clases.principal)).length, 1);
  });

  test("MAR-03: Dado cinco escaneos simultáneos, entonces un 201 y un solo registro", async () => {
    const ahora = Date.now();
    reloj.ahora = () => ahora;
    for (let ronda = 0; ronda < 3; ronda++) {
      const claseId = await crearClase(`ASI Carrera ${ronda}`, `${14 + ronda}:00`, ["maria"]);
      try {
        const token = emitirTokenQr(claseId, ahora, env.QR_SECRET).token;
        const respuestas = await carreraDeAsistencia(claseId, () =>
          Array.from({ length: 5 }, () => marcar("maria", { token })));
        assert.deepEqual(respuestas.map(r => r.statusCode).sort(), [201, 409, 409, 409, 409]);
        const ganadora = respuestas.find(r => r.statusCode === 201)!.json();
        const persistidas = await marcasDeAsistencia(claseId);
        assert.equal(persistidas.length, 1);
        const original = persistidas[0]!;
        assert.equal(original.usuarioId, sesiones.get("maria")!.id);
        assert.equal(original.actorId, sesiones.get("maria")!.id);
        assert.equal(original.origen, "QR");
        assert.equal(original.hora, ganadora.horaRegistro);
        for (const respuesta of respuestas.filter(r => r.statusCode === 409)) {
          assert.equal(respuesta.json().code, "ASISTENCIA_YA_REGISTRADA");
          assert.ok(respuesta.json().message.includes(ganadora.horaRegistro.slice(11, 16)));
        }
        assert.equal((await marcar("maria", { token })).json().code, "ASISTENCIA_YA_REGISTRADA");
        assert.deepEqual(await marcasDeAsistencia(claseId), [original]);
      } finally {
        await pool.query("delete from classes where id=$1", [claseId]);
      }
    }
  });

  test("MAR-06: una cancelación confirmada mientras el escaneo espera impide registrar asistencia", async () => {
    const cliente = await pool.connect();
    let pendiente: ReturnType<typeof marcar> | undefined;
    try {
      await cliente.query("begin");
      const bloqueo = await cliente.query<{ pid: number }>("select pg_backend_pid() as pid");
      await cliente.query("select id from classes where id = $1 for update", [clases.principal]);
      await cliente.query("update classes set estado = 'CANCELADA' where id = $1", [clases.principal]);
      pendiente = marcar("maria", { token: tokenVigente(clases.principal) });
      const respuestaPendiente = Promise.resolve(pendiente);
      await esperarBloqueadas(bloqueo.rows[0]!.pid);
      await cliente.query("commit");
      const respuesta = await respuestaPendiente;
      assert.equal(respuesta.statusCode, 409, respuesta.body);
      assert.equal(respuesta.json().code, "CLASE_CANCELADA");
      assert.equal((await registros(clases.principal)).length, 0);
    } finally {
      await cliente.query("rollback");
      await pendiente;
      cliente.release();
      await pool.query("update classes set estado = 'PROGRAMADA' where id = $1", [clases.principal]);
    }
  });

  test("MAR-07: un QR que vence mientras espera a la base se rechaza antes de insertar", async () => {
    const cliente = await pool.connect();
    let pendiente: ReturnType<typeof marcar> | undefined;
    const ahora = Date.now();
    reloj.ahora = () => ahora;
    try {
      await cliente.query("begin");
      const bloqueo = await cliente.query<{ pid: number }>("select pg_backend_pid() as pid");
      await cliente.query("select id from classes where id = $1 for update", [clases.principal]);
      pendiente = marcar("maria", { token: emitirTokenQr(clases.principal, ahora, env.QR_SECRET).token });
      const respuestaPendiente = Promise.resolve(pendiente);
      await esperarBloqueadas(bloqueo.rows[0]!.pid);
      reloj.ahora = () => ahora + 30_000;
      await cliente.query("commit");
      const respuesta = await respuestaPendiente;
      assert.equal(respuesta.statusCode, 410, respuesta.body);
      assert.equal(respuesta.json().code, "QR_EXPIRADO");
      assert.equal((await registros(clases.principal)).length, 0);
    } finally {
      await cliente.query("rollback");
      await pendiente;
      cliente.release();
    }
  });

  const rechazos: [string, () => [Cuenta, object], number, string][] = [
    ["un cuerpo sin token", () => ["maria", {}], 422, "QR_INVALIDO"],
    ["un token con la firma alterada", () => ["maria", { token: `${tokenVigente(clases.principal).slice(0, -3)}abc` }], 422, "QR_INVALIDO"],
    ["un token vencido", () => ["maria", { token: emitirTokenQr(clases.principal, Date.now() - 30_000, env.QR_SECRET).token }], 410, "QR_EXPIRADO"],
    ["un claseId de otra clase", () => ["maria", { token: tokenVigente(clases.principal), claseId: clases.lista }], 409, "QR_OTRA_CLASE"],
    ["el token de una clase cancelada", () => ["maria", { token: tokenVigente(clases.cancelada) }], 409, "CLASE_CANCELADA"],
    ["el token enviado por Luz, no inscrita", () => ["luz", { token: tokenVigente(clases.principal) }], 403, "NO_INSCRITO"],
    ["el token de una clase inexistente", () => ["maria", { token: tokenVigente("999999") }], 404, "CLASE_NO_EXISTE"]
  ];

  for (const [caso, preparar, status, code] of rechazos) {
    test(`MAR-04: Dado ${caso}, entonces ${status} ${code} sin registrar`, async () => {
      const [cuenta, cuerpo] = preparar();
      const respuesta = await marcar(cuenta, cuerpo);

      assert.equal(respuesta.statusCode, status, respuesta.body);
      assert.equal(respuesta.json().code, code);
      assert.ok(respuesta.json().message, "mensaje en español para la interfaz");
      for (const id of Object.values(clases)) assert.equal((await registros(id)).length, 0);
    });
  }

  for (const cuenta of ["carlos", "coordinadora"] as const) {
    test(`MAR-05: Dado ${cuenta}, cuando llama a marcar, entonces 403`, async () => {
      const respuesta = await marcar(cuenta, { token: tokenVigente(clases.principal) });

      assert.equal(respuesta.statusCode, 403);
      assert.equal(respuesta.json().code, "SIN_PERMISO");
    });
  }

  test("LIS-01: Dado María presente y Luz ausente, cuando la coordinadora consulta, entonces ve el resumen", async () => {
    const marca = await marcar("maria", { token: tokenVigente(clases.lista) });
    const respuesta = await llamar("coordinadora", "GET", `/api/clases/${clases.lista}/asistencia`);

    assert.equal(respuesta.statusCode, 200, respuesta.body);
    const lista = respuesta.json();
    assert.deepEqual({ inscritos: lista.inscritos, presentes: lista.presentes, ausentes: lista.ausentes }, {
      inscritos: 2,
      presentes: 1,
      ausentes: 1
    });
    assert.deepEqual(
      lista.registros.map((r: { participante: { email: string }; estado: string; horaRegistro: string | null }) => [
        r.participante.email,
        r.estado,
        r.horaRegistro
      ]),
      [
        [CUENTAS.luz, "AUSENTE", null],
        [CUENTAS.maria, "PRESENTE", marca.json().horaRegistro]
      ]
    );
    assert.deepEqual(Object.keys(lista.registros[0].participante).sort(), ["email", "id", "nombre"]);
  });

  test("LIS-02: Dado instructor asignado, entonces 200; otro agremiado recibe 403; clase inexistente 404", async () => {
    assert.equal((await llamar("carlos", "GET", `/api/clases/${clases.lista}/asistencia`)).statusCode, 200);
    assert.equal((await llamar("maria", "GET", `/api/clases/${clases.lista}/asistencia`)).statusCode, 403);
    const inexistente = await llamar("coordinadora", "GET", "/api/clases/999999/asistencia");
    assert.equal(inexistente.statusCode, 404);
    assert.equal(inexistente.json().code, "CLASE_NO_EXISTE");
  });

  test("PAR-01: Dado María, cuando consulta sus clases, entonces ve solo las suyas con miAsistencia", async () => {
    const marca = await marcar("maria", { token: tokenVigente(clases.principal) });
    const respuesta = await llamar("maria", "GET", "/api/participante/clases");

    assert.equal(respuesta.statusCode, 200, respuesta.body);
    const propias = (respuesta.json() as { id: string; miAsistencia: string | null; estado: string }[]).filter((c) =>
      Object.values(clases).includes(c.id)
    );
    assert.deepEqual(
      propias.map((c) => [c.id, c.estado, c.miAsistencia]).sort(),
      [
        [clases.cancelada, "CANCELADA", null],
        [clases.lista, "PROGRAMADA", null],
        [clases.principal, "PROGRAMADA", marca.json().horaRegistro]
      ].sort()
    );
    assert.deepEqual(Object.keys(respuesta.json()[0]).sort(), [
      "estado",
      "fecha",
      "horaFin",
      "horaInicio",
      "id",
      "instructor",
      "lugar",
      "miAsistencia",
      "nombre"
    ]);

    const deLuz = (await llamar("luz", "GET", "/api/participante/clases")).json() as { id: string }[];
    assert.deepEqual(deLuz.filter((c) => Object.values(clases).includes(c.id)).map((c) => c.id), [clases.lista]);
  });
});
