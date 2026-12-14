import { inyectarConLegal } from "../legalFixtures.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { pool } from "../../src/shared/database.js";
import { migrar } from "../../src/shared/migraciones.js";
import { redis } from "../../src/shared/redis.js";
import type { IndicadoresReporte, ReporteCurso } from "../../src/entities/reportes/reporte.js";

let app: FastifyInstance;
let cursoId: string;
let admin: string;
let alumno: string;
let segundo: string;
let instructor: string;
const personas: string[] = [];
const periodo = "desde=2007-07-01&hasta=2007-07-02";
const ruta = "/api/admin/reportes";

async function persona(nombre: string, rol: string, dni: string | null = null) {
  const fila = await pool.query<{ id: string }>(
    "insert into users(name,email,password_hash,role,dni) values($1,$2,'solo-pruebas',$3,$4) returning id::text",
    [nombre, `${randomUUID()}@pruebas.local`, rol, dni]);
  personas.push(fila.rows[0]!.id);
  return fila.rows[0]!.id;
}

before(async () => {
  await migrar(pool);
  app = await buildApp();
  admin = await persona("Administración Prueba", "admin");
  instructor = await persona("Docente Prueba", "instructor");
  alumno = await persona("=Ángela Prueba", "agremiado", "76192238");
  segundo = await persona("Bruno Prueba", "agremiado", "76192239");

  cursoId = (await pool.query<{ id: string }>(`insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,tipo_certificado)
    values($1,$2,'Capacitación & auditoría',20,'PRESENCIAL',0,10,'APROBACION') returning id::text`, [admin, instructor])).rows[0]!.id;
  await pool.query(`insert into inscripciones_curso(curso_id,usuario_id,inscrito_en)
    values($1,$2,'2007-06-30 20:00-05'),($1,$3,'2007-07-02 23:59-05')`, [cursoId, alumno, segundo]);

  const sesiones = (await pool.query<{ id: string }>(`insert into classes(curso_id,instructor_id,nombre,fecha,hora_inicio,hora_fin,lugar,estado)
    values($1,$2,'Dictada','2007-07-01','09:30','11:00','Aula','PROGRAMADA'),
    ($1,$2,'Cancelada','2007-07-02','09:30','11:00','Aula','CANCELADA'),
    ($1,$2,'Fuera del rango','2007-07-03','09:30','11:00','Aula','PROGRAMADA'),
    ($1,$2,'Futura','2099-07-01','09:30','11:00','Aula','PROGRAMADA'),
    (null,$2,'Independiente','2007-07-01','09:30','10:00','Aula','PROGRAMADA') returning id::text`, [cursoId, instructor])).rows;
  await pool.query("insert into enrollments(class_id,user_id) values($1,$3),($1,$4),($2,$4)", [sesiones[0]!.id, sesiones[1]!.id, alumno, segundo]);
  await pool.query(`insert into attendances(class_id,user_id,created_by,timestamp_lima)
    values($1,$2,$2,'2007-07-01 09:42')`, [sesiones[0]!.id, alumno]);

  const examen = (await pool.query<{ id: string }>(`insert into evaluaciones("cursoId",titulo,oficial,preguntas,"notaMinima","intentosMaximos","publicadaEn")
    values($1,'Oficial',true,'[{}]',14,3,'2007-06-28 09:00-05') returning id::text`, [cursoId])).rows[0]!.id;
  await pool.query(`insert into "intentosEvaluacion"("evaluacionId","cursoId","usuarioId","operacionId","respuestasHash",numero,nota,"enviadoEn")
    values($1,$2,$3,$4,repeat('a',64),1,13,'2007-07-01 16:00-05'),($1,$2,$3,$5,repeat('b',64),2,17,'2007-07-02 23:59-05')`,
  [examen, cursoId, alumno, randomUUID(), randomUUID()]);
  await pool.query(`insert into certificados_curso(curso_id,usuario_id,codigo,tipo,archivo,emitido_en,estado)
    values($1,$2,$4,'APROBACION','12345'::bytea,'2007-07-02 22:00-05','VALIDO'),
    ($1,$3,$5,'PARTICIPACION','12345'::bytea,'2007-07-02 21:00-05','ANULADO')`,
  [cursoId, alumno, segundo, randomUUID(), randomUUID()]);
  await pool.query(`insert into "obligacionesPago"("cursoId","usuarioId","intentoId",concepto,"importeCentimos",moneda,estado,medio,"creadoEn","pagadoEn")
    values($1,$2,$3,'CONSTANCIA',12345,'PEN','PAGADO','EFECTIVO','2007-07-01 09:00-05','2007-07-02 23:55-05')`, [cursoId, alumno, randomUUID()]);
});

after(async () => {
  try {
    await pool.query("delete from classes where instructor_id=$1", [instructor]);
    await pool.query('delete from "obligacionesPago" where "cursoId"=$1', [cursoId]);
    await pool.query("delete from cursos where id=$1", [cursoId]);
    await pool.query("delete from users where id=any($1::bigint[])", [personas]);
  } finally {
    await app?.close();
    redis.disconnect();
    await pool.end();
  }
});

function pedir(path: string, actor: string | null = admin) {
  return inyectarConLegal(app, { url: ruta + path, headers: actor ? { authorization: `Bearer ${app.jwt.sign({ sub: actor })}` } : {} });
}

test("página y totales se calculan de las mismas filas filtradas", async () => {
  const respuesta = await pedir(`/cursos/${cursoId}?${periodo}&limite=1`);
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  const reporte = respuesta.json<ReporteCurso>();
  assert.equal(reporte.items.length, 1);
  assert.deepEqual(reporte.totales, { filas: 2, inscripciones: 1, aprobados: 1, pagos: 1, pendientes: 0, importePagadoCentimos: 12345, certificados: 1 });
  const primera = reporte.items[0]!;
  assert.equal(primera.dniEnmascarado, "****2238");
  assert.equal(primera.nota, 17);
  assert.equal(primera.aprobado, true);
  assert.equal(primera.presentes, 1);
  assert.equal(primera.sesiones, 1);
  assert.doesNotMatch(respuesta.body, /7619223/);
  assert.equal((await pedir(`/cursos/${cursoId}?${periodo}&limite=1&pagina=2`)).json<ReporteCurso>().items[0]?.nombre, "Bruno Prueba");
  const fuera = (await pedir(`/cursos/${cursoId}?${periodo}&limite=1&pagina=3`)).json<ReporteCurso>();
  assert.equal(fuera.items.length, 0);
  assert.equal(fuera.totales.filas, 2);
});

test("el periodo cuenta horas una vez por sesión, excluye canceladas y aplica el día de Lima", async () => {
  const respuesta = await pedir(`/indicadores?${periodo}&cursoId=${cursoId}`);
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  assert.deepEqual(respuesta.json<IndicadoresReporte>(), { horasDictadas: 1.5, certificados: 1, presentes: 1, oportunidades: 2, porcentajeAsistencia: 50 });
  assert.equal((await pedir(`/indicadores?${periodo}`)).json<IndicadoresReporte>().horasDictadas, 2);
  assert.equal((await pedir(`/indicadores?cursoId=${cursoId}&desde=2099-07-01&hasta=2099-07-01`)).json<IndicadoresReporte>().porcentajeAsistencia, null);
});

test("las rutas exigen ADMIN y validan filtros y formato", async () => {
  const rutas = [`/cursos/${cursoId}`, "/indicadores", `/exportar/pdf?cursoId=${cursoId}`, "/exportar/xlsx"];
  for (const path of rutas) {
    assert.equal((await pedir(path, null)).statusCode, 401);
    assert.equal((await pedir(path, alumno)).statusCode, 403);
    assert.equal((await pedir(path, instructor)).statusCode, 403);
  }
  assert.equal((await pedir("/indicadores?desde=2026-02-30")).statusCode, 422);
  assert.equal((await pedir("/indicadores?desde=0000-01-01")).statusCode, 422);
  assert.equal((await pedir("/indicadores?desde=2026-04-01&hasta=2026-01-01")).statusCode, 422);
  assert.equal((await pedir("/exportar/csv")).statusCode, 422);
  assert.equal((await pedir("/cursos/999999999999999")).statusCode, 404);
  assert.equal((await pedir("/indicadores?cursoId=999999999999999")).statusCode, 404);
});

test("PDF y XLSX incluyen filtros y filas completas con DNI parcial", async () => {
  const filtros = `cursoId=${cursoId}&${periodo}`;
  const pdf = await pedir(`/exportar/pdf?${filtros}`);
  assert.equal(pdf.statusCode, 200);
  assert.equal(pdf.headers["cache-control"], "private, no-store");
  assert.match(String(pdf.headers["content-type"]), /application\/pdf/);
  const texto = [...pdf.body.matchAll(/<([0-9a-f]*)> Tj/g)].map(m => Buffer.from(m[1]!, "hex").toString("latin1")).join("\n");
  for (const valor of ["Capacitación & auditoría", "2007-07-01", "2007-07-02", "****2238", "****2239"]) assert.ok(texto.includes(valor), valor);
  assert.doesNotMatch(texto, /7619223/);
  const excel = await pedir(`/exportar/xlsx?${filtros}`);
  assert.equal(excel.statusCode, 200, excel.body.slice(0, 100));
  assert.match(String(excel.headers["content-type"]), /spreadsheetml/);
  const carpeta = mkdtempSync(join(tmpdir(), "hu23-xlsx-"));
  const archivo = join(carpeta, "reporte.xlsx");
  try {
    writeFileSync(archivo, excel.rawPayload);
    const xml = execFileSync("unzip", ["-p", archivo, "xl/*.xml"], { encoding: "utf8" });
    for (const valor of ["2007-07-01", "2007-07-02", "****2238", "****2239", "=Ángela Prueba"]) assert.ok(xml.includes(valor), valor);
    assert.doesNotMatch(xml, /7619223|<f(?:\s|>)/);
  } finally {
    unlinkSync(archivo);
    rmdirSync(carpeta);
  }
  const global = await pedir(`/exportar/pdf?${periodo}`);
  assert.equal(global.statusCode, 200);
});
