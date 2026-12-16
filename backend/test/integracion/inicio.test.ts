import { inyectarConLegal } from "../legalFixtures.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { pool } from "../../src/shared/database.js";
import { migrar } from "../../src/shared/migraciones.js";
import { redis } from "../../src/shared/redis.js";

let app: FastifyInstance;
const actores = new Map<string, string>();
let cursoId: string;
let cursoPagoId: string;
let pagoVigenteId: string;
let referencia = "";

function pedir(persona?: string) {
  const sub = persona && actores.get(persona);
  return inyectarConLegal(app, { url: "/api/inicio", headers: sub ? { authorization: `Bearer ${app.jwt.sign({ sub })}` } : {} });
}

before(async () => {
  await migrar(pool);
  app = await buildApp();
  referencia = randomUUID().slice(0, 8);
  for (const [nombre, rol] of [["Admin", "admin"], ["Docente Uno", "instructor"], ["Docente Dos", "instructor"],
    ["Agremiada Uno", "agremiado"], ["Agremiada Dos", "agremiado"]] as const) {
    const { rows } = await pool.query<{ id: string }>(
      "insert into users(name,email,password_hash,role) values($1,$2,'prueba',$3) returning id::text",
      [nombre, `${actores.size}-${referencia}@prueba.local`, rol]);
    actores.set(nombre, rows[0]!.id);
  }
  const admin = actores.get("Admin")!;
  const docente = actores.get("Docente Uno")!;
  const { rows } = await pool.query<{ id: string }>(`insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,tipo_certificado,estado)
    values($1,$2,$3,12,'PRESENCIAL',0,20,'PARTICIPACION','PUBLICADO') returning id::text`,
  [admin, docente, `Curso panel ${referencia}`]);
  cursoId = rows[0]!.id;
  const uno = actores.get("Agremiada Uno")!;
  const dos = actores.get("Agremiada Dos")!;
  await pool.query(`insert into inscripciones_curso(curso_id,usuario_id,inscrito_en)
    values($1,$2,now()),($1,$3,now()-interval '2 days')`, [cursoId, uno, dos]);
  const sesiones = (await pool.query<{ id: string }>(`insert into classes(curso_id,instructor_id,nombre,fecha,hora_inicio,hora_fin,lugar,estado)
    values($1,$2,'Clase de hoy',(now() at time zone 'America/Lima')::date,'00:00','00:15','Aula','PROGRAMADA'),
    ($1,$2,'Clase de mañana',(now() at time zone 'America/Lima')::date+1,'09:00','10:00','Aula','PROGRAMADA'),
    ($1,$3,'Clase de otro instructor',(now() at time zone 'America/Lima')::date,'02:00','03:00','Aula','PROGRAMADA'),
    ($1,$2,'Clase cancelada',(now() at time zone 'America/Lima')::date,'06:00','07:00','Aula','CANCELADA') returning id::text`,
  [cursoId, docente, actores.get("Docente Dos")])).rows;
  await pool.query("insert into enrollments(class_id,user_id) values($1,$3),($1,$4),($2,$3)", [sesiones[0]!.id, sesiones[1]!.id, uno, dos]);
  await pool.query(`insert into certificados_curso(curso_id,usuario_id,codigo,tipo,archivo,estado)
    values($1,$2,$4,'PARTICIPACION','12345'::bytea,'VALIDO'),($1,$3,$5,'PARTICIPACION','12345'::bytea,'ANULADO')`,
  [cursoId, uno, dos, `HU12-${referencia}`, `HU12-OTRO-${referencia}`]);

  cursoPagoId = (await pool.query<{ id: string }>(`insert into cursos
    (creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,tipo_certificado,estado,"modalidadCobro","plazoPagoMinutos")
    values($1,$2,$3,12,'PRESENCIAL',50,20,'PARTICIPACION','PUBLICADO','PREVIO',60) returning id::text`,
  [admin, docente, `Curso de pago ${referencia}`])).rows[0]!.id;
  for (const [usuario, vigente] of [[uno, true], [dos, false]] as const) {
    const intento = randomUUID();
    await pool.query(`insert into "intentosInscripcion"(id,"cursoId","usuarioId","modalidadCobro","importeCentimos","versionCobro",
      "plazoPagoMinutos","inscritoEn","venceEn",estado)
      values($1,$2,$3,'PREVIO',5000,1,60,now()-interval '2 hours',now()+$4::interval,'PENDIENTE_PAGO')`,
    [intento, cursoPagoId, usuario, vigente ? '1 hour' : '-1 hour']);
    await pool.query(`insert into inscripciones_curso(curso_id,usuario_id,estado,"intentoId")
      values($1,$2,'PENDIENTE_PAGO',$3)`, [cursoPagoId, usuario, intento]);
    const pago = (await pool.query<{ id: string }>(`insert into "obligacionesPago"("cursoId","usuarioId","intentoId",concepto,"importeCentimos",moneda)
      values($1,$2,$3,'CURSO',5000,'PEN') returning id::text`, [cursoPagoId, usuario, intento])).rows[0]!.id;
    await pool.query(`update "intentosInscripcion" set "pagoId"=$2 where id=$1`, [intento, pago]);
    const operacion = randomUUID();
    const destino = randomUUID();
    const entorno = vigente ? env.pagosEntorno : env.pagosEntorno === 'sandbox' ? 'produccion' : 'sandbox';
    await pool.query(`insert into "operacionesPago"(id,"pagoId",medio,clave,"cargaHash",estado,entorno)
      values($1,$2,'TRANSFERENCIA',$3,repeat('a',64),'DECLARADO',$4)`, [operacion, pago, randomUUID(), entorno]);
    await pool.query(`insert into "destinosTransferencia"(id,"pagoId",banco,titular,cuenta,cci)
      values($1,$2,'Banco ficticio','Cuenta de prueba','1234567890','12345678901234567890')`, [destino, pago]);
    await pool.query(`insert into "transferenciasPago"("operacionId","destinoId",referencia,"fechaOperacion")
      values($1,$2,$3,current_date)`, [operacion, destino, randomUUID()]);
    if (vigente) pagoVigenteId = pago;
  }
});

after(async () => {
  try {
    await pool.query("delete from classes where curso_id=$1", [cursoId]);
    await pool.query(`delete from "transferenciasPago" t using "operacionesPago" o, "obligacionesPago" p
      where t."operacionId"=o.id and o."pagoId"=p.id and p."cursoId"=$1`, [cursoPagoId]);
    await pool.query(`delete from "operacionesPago" o using "obligacionesPago" p where o."pagoId"=p.id and p."cursoId"=$1`, [cursoPagoId]);
    await pool.query(`delete from "destinosTransferencia" d using "obligacionesPago" p where d."pagoId"=p.id and p."cursoId"=$1`, [cursoPagoId]);
    await pool.query(`update "intentosInscripcion" set "pagoId"=null where "cursoId"=$1`, [cursoPagoId]);
    await pool.query(`delete from "obligacionesPago" where "cursoId"=$1`, [cursoPagoId]);
    await pool.query("delete from cursos where id=$1", [cursoId]);
    await pool.query("delete from cursos where id=$1", [cursoPagoId]);
    await pool.query("delete from users where id=any($1::bigint[])", [[...actores.values()]]);
  } finally {
    await app?.close();
    redis.disconnect();
    await pool.end();
  }
});

test("el agremiado ve únicamente sus cursos, próximas sesiones y certificados vigentes", async () => {
  const respuesta = await pedir("Agremiada Uno");
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  assert.equal(respuesta.headers["cache-control"], "private, no-store");
  const data = respuesta.json();
  assert.equal(data.rol, "AGREMIADO");
  assert.ok(data.cursos.items.some((c: { id: string }) => c.id === cursoId));
  assert.ok(data.sesiones.items.some((s: { nombre: string }) => s.nombre === "Clase de mañana"));
  assert.deepEqual(data.certificados.items.map((c: { codigo: string }) => c.codigo), [`HU12-${referencia}`]);
  assert.deepEqual(data.pagos.items.map((pago: { id: string; importeCentimos: number }) => [pago.id, pago.importeCentimos]), [[pagoVigenteId, 5000]]);
  const otra = (await pedir("Agremiada Dos")).json();
  assert.equal(otra.certificados.total, 0);
  assert.equal(otra.pagos.total, 0);
  assert.doesNotMatch(respuesta.body, /Agremiada Dos|inscripcionesHoy/);
});

test("el instructor ve solo sus sesiones de hoy y la lista de inscritos de cada sesión", async () => {
  const respuesta = await pedir("Docente Uno");
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  const data = respuesta.json();
  assert.equal(data.rol, "INSTRUCTOR");
  assert.equal(data.sesiones.total, 1);
  assert.deepEqual(data.sesiones.items.map((sesion: { nombre: string; inscritos: number; participantes: string[] }) => [sesion.nombre, sesion.inscritos, sesion.participantes]),
    [["Clase de hoy", 2, ["Agremiada Dos", "Agremiada Uno"]]]);
  assert.doesNotMatch(respuesta.body, /@prueba|Clase de mañana|Clase cancelada/);
});

test("el administrador ve el resumen de cursos, inscripciones y sesiones del CPPP", async () => {
  const respuesta = await pedir("Admin");
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  const data = respuesta.json();
  assert.equal(data.rol, "ADMIN");
  assert.ok(data.cursos.items.some((c: { id: string }) => c.id === cursoId));
  assert.ok(data.inscripcionesHoy.items.some((i: { cursoId: string; total: number }) => i.cursoId === cursoId && i.total === 1));
  assert.ok(data.sesiones.items.every((s: { nombre: string }) => s.nombre !== "Clase cancelada"));
  assert.deepEqual(data.pagos.items.filter((pago: { cursoId: string }) => pago.cursoId === cursoPagoId)
    .map((pago: { id: string }) => pago.id), [pagoVigenteId]);
  assert.equal((await pedir()).statusCode, 401);
});
