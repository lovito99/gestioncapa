import { inyectarConLegal } from "../legalFixtures.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, before, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { PDFDocument } from "pdf-lib";
import { buildApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { emitirTokenQr, reloj } from "../../src/services/qr/qrToken.js";
import { pool } from "../../src/shared/database.js";
import { migrar } from "../../src/shared/migraciones.js";
import { redis } from "../../src/shared/redis.js";
import { carreraDeAsistencia, exigirEntornoAsistencia, marcasDeAsistencia } from "./asistenciaFixtures.js";

type Cuenta = "admin" | "docente" | "delegado" | "titular" | "otra" | "sinSesiones";
type ClasePrueba = { id: string };
let app: FastifyInstance;
const marca = randomUUID();
const personas = new Map<Cuenta, { id: string; token: string; email: string }>();
const clases: string[] = [];
const cursos: string[] = [];
const relojReal = reloj.ahora;
const dniPrueba = "09876543";

const id = (cuenta: Cuenta) => personas.get(cuenta)!.id;
const llamar = (cuenta: Cuenta, method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object) =>
  inyectarConLegal(app, { method, url, headers: { authorization: `Bearer ${personas.get(cuenta)!.token}` },
    ...(payload ? { payload } : {}) });
const confirmar = async (solicitud: ReturnType<typeof llamar>, codigo: number) => {
  const respuesta = await solicitud;
  assert.equal(respuesta.statusCode, codigo, respuesta.body);
  return respuesta;
};
const puerta = (clase: ClasePrueba) => `/api/clases/${clase.id}/asistencia/puerta`;
const miQr = (cuenta: Cuenta) => llamar(cuenta, "GET", "/api/participante/mi-qr");
const rotatorio = (clase: ClasePrueba) => emitirTokenQr(clase.id, reloj.ahora(), env.QR_SECRET).token;

async function crearClase(extra: object = {}, inscritas: Cuenta[] = ["titular"]): Promise<ClasePrueba> {
  // Días distintos evitan solapamientos sin depender de los datos de otras suites.
  const fecha = new Date(Date.UTC(2038, 0, 1 + clases.length)).toISOString().slice(0, 10);
  const clase = (await confirmar(llamar("admin", "POST", "/api/clases", {
    nombre: `HU08 ${marca} ${clases.length}`, instructorId: id("docente"), fecha,
    horaInicio: "08:00", horaFin: "09:00", lugar: "Sala de prueba", ...extra
  }), 201)).json<ClasePrueba>();
  clases.push(clase.id);
  for (const cuenta of inscritas) {
    await confirmar(llamar("admin", "POST", `/api/clases/${clase.id}/inscritos`, {
      email: personas.get(cuenta)!.email
    }), 201);
  }
  return clase;
}

const marcas = (clase: ClasePrueba) => marcasDeAsistencia(clase.id);

before(async () => {
  exigirEntornoAsistencia();
  await migrar(pool);
  app = await buildApp();
  for (const cuenta of ["admin", "docente", "delegado", "titular", "otra", "sinSesiones"] as const) {
    const rol = cuenta === "admin" ? "admin" : ["docente", "delegado"].includes(cuenta) ? "instructor" : "agremiado";
    const email = `hu08-${marca}-${cuenta}@prueba.local`;
    const usuario = (await pool.query<{ id: string }>(
      `insert into users(name,email,password_hash,role) values($1,$2,'sin-acceso-por-clave',$3) returning id::text`,
      [`Prueba ${cuenta}`, email, rol])).rows[0]!;
    // JWT real con sujeto de fixture; el guard sigue consultando cuenta y permisos en la BD.
    personas.set(cuenta, { ...usuario, email, token: app.jwt.sign({ sub: usuario.id }) });
  }
  await pool.query("update users set dni=$1 where id=$2", [dniPrueba, id("titular")]);
});

afterEach(() => { reloj.ahora = relojReal; });
after(async () => {
  try {
    if (clases.length) {
      const reuniones = `select identificador from reuniones where "claseIdentificador"=any($1::bigint[])`;
      await pool.query(`delete from "notificacionesReunion" where "reunionIdentificador" in (${reuniones})`, [clases]);
      await pool.query(`delete from "participantesReunion" where "reunionIdentificador" in (${reuniones})`, [clases]);
      await pool.query('delete from reuniones where "claseIdentificador"=any($1::bigint[])', [clases]);
      await pool.query('delete from "correccionesAsistenciaPuerta" where "claseId"=any($1::bigint[])', [clases]);
      await pool.query("delete from classes where id=any($1::bigint[])", [clases]);
    }
    if (cursos.length) {
      await pool.query("delete from inscripciones_curso where curso_id=any($1::bigint[])", [cursos]);
      await pool.query("delete from cursos where id=any($1::bigint[])", [cursos]);
    }
    if (personas.size) await pool.query("delete from users where id=any($1::bigint[])", [[...personas.values()].map(p => p.id)]);
  } finally {
    try { await app?.close(); } finally { await pool.end(); redis.disconnect(); }
  }
});

test("B2/B3: rotatorio, QR personal y DNI compiten por una marca y preservan al ganador", async () => {
  const ahora = Date.now();
  reloj.ahora = () => ahora;
  const personal = (await confirmar(miQr("titular"), 200)).json().token as string;
  for (let ronda = 0; ronda < 3; ronda++) {
    const clase = await crearClase();
    const token = rotatorio(clase);
    const intentos = [
      { cuenta: "titular" as const, url: "/api/asistencia/marcar", cuerpo: { token }, origen: "QR" },
      { cuenta: "docente" as const, url: puerta(clase), cuerpo: { token: personal }, origen: "QR_PUERTA" },
      { cuenta: "admin" as const, url: puerta(clase), cuerpo: { participanteId: id("titular") }, origen: "DNI" }
    ];
    const respuestas = await carreraDeAsistencia(clase.id, () =>
      intentos.map(intento => llamar(intento.cuenta, "POST", intento.url, intento.cuerpo)));
    assert.deepEqual(respuestas.map(r => r.statusCode).sort(), [201, 409, 409]);
    const indice = respuestas.findIndex(r => r.statusCode === 201);
    const ganadora = respuestas[indice]!.json();
    const ganador = intentos[indice]!;
    const persistidas = await marcas(clase);
    assert.equal(persistidas.length, 1);
    const original = persistidas[0]!;
    assert.equal(original.usuarioId, id("titular"));
    assert.equal(original.actorId, id(ganador.cuenta));
    assert.equal(original.origen, ganador.origen);
    assert.equal(original.hora, ganadora.horaRegistro);
    if (ganador.origen !== "QR") assert.equal(original.id, ganadora.marcaId);
    for (const [posicion, respuesta] of respuestas.entries()) {
      if (posicion === indice) continue;
      assert.equal(respuesta.json().code, "ASISTENCIA_YA_REGISTRADA");
      if (intentos[posicion]!.origen === "QR") {
        assert.ok(respuesta.json().message.includes(original.hora.slice(11, 16)));
      } else {
        assert.equal(respuesta.json().details.horaRegistro, original.hora);
        assert.equal(respuesta.json().details.participante.id, id("titular"));
      }
    }
    for (const intento of intentos) {
      const repetida = await confirmar(llamar(intento.cuenta, "POST", intento.url, intento.cuerpo), 409);
      assert.equal(repetida.json().code, "ASISTENCIA_YA_REGISTRADA");
    }
    assert.deepEqual(await marcas(clase), [original]);
  }
});

test("HU-39: alterar la firma de un QR personal válido no registra asistencia", async () => {
  const clase = await crearClase();
  const { token } = (await confirmar(miQr("titular"), 200)).json<{ token: string }>();
  const firma = token.lastIndexOf(".") + 1;
  const alterado = token.slice(0, firma) + (token[firma] === "A" ? "B" : "A") + token.slice(firma + 1);
  const rechazo = await confirmar(llamar("docente", "POST", puerta(clase), { token: alterado }), 422);
  assert.equal(rechazo.json().code, "QR_PERSONAL_INVALIDO");
  assert.deepEqual(await marcas(clase), []);
  await confirmar(llamar("docente", "POST", puerta(clase), { token }), 201);
});

for (const metodo of ["QR", "DNI"] as const) {
  test(`HU-39: la primera marca por ${metodo} se conserva al repetir por QR personal y DNI`, async () => {
    const clase = await crearClase();
    const url = puerta(clase);
    const busqueda = await confirmar(llamar("docente", "POST", `${url}/buscar-dni`, { dni: dniPrueba }), 200);
    const participanteId = busqueda.json().resultados[0].participante.id;
    assert.equal(participanteId, id("titular"));
    const entradas = { DNI: { participanteId }, QR: { token: (await confirmar(miQr("titular"), 200)).json().token } };
    const alta = (await confirmar(llamar("docente", "POST", url, entradas[metodo]), 201)).json();
    assert.equal(alta.metodo, metodo);
    for (const entrada of Object.values(entradas)) {
      const repetida = await confirmar(llamar("docente", "POST", url, entrada), 409);
      assert.equal(repetida.json().code, "ASISTENCIA_YA_REGISTRADA");
    }
    assert.deepEqual(await marcas(clase), [{ id: alta.marcaId, usuarioId: participanteId,
      actorId: id("docente"), origen: metodo === "QR" ? "QR_PUERTA" : "DNI", hora: alta.horaRegistro }]);
  });
}

test("B3: pares distintos se registran y las consultas conservan privacidad y ceros", async () => {
  const clase = await crearClase({}, ["titular", "otra"]);
  const segunda = await crearClase();
  const vacia = await crearClase({}, []);
  const listaVacia = (await confirmar(llamar("admin", "GET", `/api/clases/${vacia.id}/asistencia`), 200)).json();
  assert.deepEqual(listaVacia, { inscritos: 0, presentes: 0, ausentes: 0, registros: [] });
  const contexto = (await confirmar(llamar("docente", "GET", puerta(clase)), 200)).json();
  assert.equal(contexto.presentes, 0);
  assert.deepEqual(contexto.recientes, []);
  const respuestas = await Promise.all([
    llamar("titular", "POST", "/api/asistencia/marcar", { token: rotatorio(clase) }),
    llamar("otra", "POST", "/api/asistencia/marcar", { token: rotatorio(clase) }),
    llamar("titular", "POST", "/api/asistencia/marcar", { token: rotatorio(segunda) })
  ]);
  assert.deepEqual(respuestas.map(r => r.statusCode), [201, 201, 201]);
  assert.equal((await marcas(clase)).length, 2);
  assert.equal((await marcas(segunda)).length, 1);
  const propias = (await confirmar(llamar("otra", "GET", "/api/participante/clases"), 200)).json<{ id: string }[]>();
  assert.deepEqual(propias.map(c => c.id), [clase.id]);
  assert.ok(!JSON.stringify(propias).includes(personas.get("titular")!.email));
});

test("B5: credencial propia estable, nulos, privacidad y PDF válido", async () => {
  const [primera, segunda, ajena] = await Promise.all([
    confirmar(miQr("titular"), 200), confirmar(miQr("titular"), 200), confirmar(miQr("otra"), 200)
  ]);
  assert.equal(primera.json().token, segunda.json().token);
  assert.notEqual(primera.json().token, ajena.json().token);
  assert.equal(primera.json().dniParcial, "•••• 6543");
  assert.ok(!primera.body.includes(dniPrueba));
  assert.equal(ajena.json().dniParcial, null);
  assert.match(String(primera.headers["cache-control"]), /no-store/);
  await confirmar(miQr("admin"), 403);
  for (const cuenta of ["titular", "otra"] as const) {
    const respuesta = await confirmar(llamar(cuenta, "GET", "/api/participante/mi-qr/pdf"), 200);
    assert.match(String(respuesta.headers["content-type"]), /application\/pdf/);
    assert.match(String(respuesta.headers["content-disposition"]), /attachment/);
    assert.match(String(respuesta.headers["cache-control"]), /no-store/);
    const pdf = await PDFDocument.load(respuesta.rawPayload);
    assert.equal(pdf.getPageCount(), 1);
    assert.equal(pdf.getTitle(), "Mi QR de asistencia");
  }
  assert.equal((await confirmar(miQr("sinSesiones"), 200)).json().proximaSesion, null);
});

test("B5: encargado delegado, reasignación y bloqueo del rotatorio conservan permisos", async () => {
  const clase = await crearClase({ encargadoId: id("delegado"), qrRotatorio: false });
  await confirmar(llamar("docente", "GET", puerta(clase)), 403);
  assert.equal((await confirmar(llamar("delegado", "GET", puerta(clase)), 200)).json().verListaCompleta, false);
  await confirmar(llamar("delegado", "GET", `/api/clases/${clase.id}/asistencia`), 403);
  const delegadas = (await confirmar(llamar("delegado", "GET", "/api/instructor/clases/puerta"), 200)).json<{ id: string }[]>();
  assert.ok(delegadas.some(c => c.id === clase.id));
  const bloqueada = await confirmar(llamar("titular", "POST", "/api/asistencia/marcar", { token: rotatorio(clase) }), 409);
  assert.equal(bloqueada.json().code, "QR_ROTATORIO_DESACTIVADO");
  await pool.query('update classes set "encargadoAsistenciaId"=null where id=$1', [clase.id]);
  await confirmar(llamar("delegado", "GET", puerta(clase)), 403);
  await confirmar(llamar("docente", "GET", puerta(clase)), 200);
  assert.deepEqual(await marcas(clase), []);
});

test("B5: búsqueda exacta, cuerpos inválidos y no inscritos no exponen identidad ni crean marcas", async () => {
  const clase = await crearClase();
  const url = puerta(clase);
  await confirmar(llamar("titular", "GET", url), 403);
  for (const cuerpo of [{}, { dni: "0987" }, { dni: dniPrueba, extra: true }]) {
    assert.equal((await confirmar(llamar("docente", "POST", `${url}/buscar-dni`, cuerpo), 422)).json().code, "DNI_INVALIDO");
  }
  const encontrada = await confirmar(llamar("docente", "POST", `${url}/buscar-dni`, { dni: dniPrueba }), 200);
  assert.equal(encontrada.json().resultados[0].participante.id, id("titular"));
  assert.ok(!encontrada.body.includes(dniPrueba));
  assert.deepEqual((await confirmar(llamar("docente", "POST", `${url}/buscar-dni`, { dni: "00000000" }), 200)).json().resultados, []);
  for (const cuerpo of [{}, { participanteId: "0" }, { participanteId: id("titular"), token: "x" }]) {
    assert.equal((await confirmar(llamar("docente", "POST", url, cuerpo), 422)).json().code, "VALIDACION");
  }
  for (const token of ["x", rotatorio(clase)]) {
    assert.equal((await confirmar(llamar("docente", "POST", url, { token }), 422)).json().code, "QR_PERSONAL_INVALIDO");
  }
  const ajeno = (await confirmar(miQr("otra"), 200)).json().token;
  const rechazo = await confirmar(llamar("docente", "POST", url, { token: ajeno }), 409);
  assert.equal(rechazo.json().code, "NO_INSCRITO");
  assert.ok(!rechazo.body.includes("Prueba otra"));
  await confirmar(llamar("docente", "GET", "/api/clases/no-id/asistencia/puerta"), 404);
  await confirmar(llamar("docente", "GET", "/api/clases/999999999999999/asistencia/puerta"), 404);
  assert.deepEqual(await marcas(clase), []);
});

test("B5: rectificación concreta conserva auditoría y no elimina marcas ajenas o históricas", async () => {
  const clase = await crearClase();
  const url = puerta(clase);
  const token = (await confirmar(miQr("titular"), 200)).json().token;
  const qr = (await confirmar(llamar("admin", "POST", url, { token }), 201)).json();
  assert.equal(qr.metodo, "QR");
  assert.equal(qr.participante.dniParcial, "•••• 6543");
  const duplicada = await confirmar(llamar("docente", "POST", url, { participanteId: id("titular") }), 409);
  assert.equal(duplicada.json().details.horaRegistro, qr.horaRegistro);
  await confirmar(llamar("docente", "DELETE", `${url}/${qr.marcaId}`), 409);
  assert.equal((await marcas(clase)).length, 1);
  await confirmar(llamar("admin", "DELETE", `${url}/${qr.marcaId}`), 204);
  const auditoria = await pool.query('select "actorId"::text as actor, origen from "correccionesAsistenciaPuerta" where "marcaId"=$1', [qr.marcaId]);
  assert.deepEqual(auditoria.rows, [{ actor: id("admin"), origen: "QR_PUERTA" }]);
  await confirmar(llamar("admin", "DELETE", `${url}/${qr.marcaId}`), 409);
  await confirmar(llamar("admin", "DELETE", `${url}/invalida`), 404);
  const dni = (await confirmar(llamar("docente", "POST", url, { participanteId: id("titular") }), 201)).json();
  assert.equal(dni.metodo, "DNI");
  const contexto = (await confirmar(llamar("docente", "GET", url), 200)).json();
  assert.equal(contexto.presentes, 1);
  assert.equal(contexto.recientes[0].marcaId, dni.marcaId);
  await confirmar(llamar("docente", "DELETE", `${url}/${dni.marcaId}`), 204);
  await confirmar(llamar("titular", "POST", "/api/asistencia/marcar", { token: rotatorio(clase) }), 201);
  const historica = (await marcas(clase))[0]!;
  await confirmar(llamar("admin", "DELETE", `${url}/${historica.id}`), 409);
  assert.deepEqual(await marcas(clase), [historica]);
});

test("B5: cuentas inactivas, cancelación y sesión virtual rechazan sin asistencia", async () => {
  const cancelada = await crearClase();
  await confirmar(llamar("admin", "POST", `/api/clases/${cancelada.id}/cancelar`), 200);
  assert.equal((await confirmar(llamar("docente", "GET", puerta(cancelada)), 409)).json().code, "CLASE_CANCELADA");
  const virtual = await crearClase({ modalidad: "VIRTUAL" });
  assert.equal((await confirmar(llamar("docente", "GET", puerta(virtual)), 409)).json().code, "SESION_VIRTUAL");
  const clase = await crearClase();
  const token = (await confirmar(miQr("titular"), 200)).json().token;
  await pool.query("update users set active=false where id=any($1::bigint[])", [[id("titular"), id("delegado")]]);
  try {
    await confirmar(miQr("titular"), 401);
    await confirmar(llamar("delegado", "GET", puerta(clase)), 401);
    assert.equal((await confirmar(llamar("docente", "POST", puerta(clase), { token }), 422)).json().code, "QR_PERSONAL_INVALIDO");
    assert.equal((await confirmar(llamar("docente", "POST", puerta(clase), { participanteId: id("titular") }), 409)).json().code, "NO_INSCRITO");
  } finally {
    await pool.query("update users set active=true where id=any($1::bigint[])", [[id("titular"), id("delegado")]]);
  }
  assert.deepEqual(await marcas(clase), []);
});

test("B5: acceso de curso revocado y curso cerrado se revalidan en ambos métodos", async () => {
  const curso = (await pool.query<{ id: string }>(
    `insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,tipo_certificado,estado)
     values($1,$2,$3,8,'PRESENCIAL',20,5,'PARTICIPACION','PUBLICADO') returning id::text`,
    [id("admin"), id("docente"), `HU08 ${marca}`])).rows[0]!;
  cursos.push(curso.id);
  const clase = await crearClase();
  await pool.query("update classes set curso_id=$1 where id=$2", [curso.id, clase.id]);
  await pool.query("insert into inscripciones_curso(curso_id,usuario_id,estado) values($1,$2,'PENDIENTE_PAGO')", [curso.id, id("titular")]);
  assert.equal((await confirmar(llamar("docente", "GET", puerta(clase)), 200)).json().inscritos, 0);
  assert.deepEqual((await confirmar(llamar("docente", "POST", `${puerta(clase)}/buscar-dni`, { dni: dniPrueba }), 200)).json().resultados, []);
  assert.equal((await confirmar(llamar("docente", "POST", puerta(clase), { participanteId: id("titular") }), 409)).json().code, "NO_INSCRITO");
  assert.equal((await confirmar(llamar("titular", "POST", "/api/asistencia/marcar", { token: rotatorio(clase) }), 403)).json().code, "NO_INSCRITO");
  await pool.query("update cursos set estado='CERRADO' where id=$1", [curso.id]);
  assert.equal((await confirmar(llamar("docente", "GET", puerta(clase)), 409)).json().code, "CURSO_CERRADO");
  assert.equal((await confirmar(llamar("titular", "POST", "/api/asistencia/marcar", { token: rotatorio(clase) }), 409)).json().code, "CURSO_CERRADO");
  assert.deepEqual(await marcas(clase), []);
});

test("B5: límite DNI por operador conserva Retry-After y privacidad", async () => {
  const clase = await crearClase();
  const clave = `gestioncapa:${env.DB_NAME}:acceso:puerta:dni:${id("admin")}`;
  try {
    const respuestas = await Promise.all(Array.from({ length: 31 }, () =>
      llamar("admin", "POST", `${puerta(clase)}/buscar-dni`, { dni: dniPrueba })));
    assert.equal(respuestas.filter(r => r.statusCode === 200).length, 30);
    const limitadas = respuestas.filter(r => r.statusCode === 429);
    assert.equal(limitadas.length, 1);
    assert.equal(limitadas[0]!.json().code, "LIMITE_PETICIONES");
    assert.ok(Number(limitadas[0]!.headers["retry-after"]) > 0);
    assert.ok(respuestas.every(r => !r.body.includes(dniPrueba)));
    await confirmar(llamar("docente", "POST", `${puerta(clase)}/buscar-dni`, { dni: dniPrueba }), 200);
  } finally {
    await redis.del(clave);
  }
});
