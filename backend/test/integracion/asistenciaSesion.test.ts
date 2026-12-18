import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { env } from "../../src/config/env.js";
import { purgarSustentos } from "../../src/repositories/asistencia/asistenciaSesionRepository.js";
import { emitirTokenQr } from "../../src/services/qr/qrToken.js";
import { buildApp } from "../../src/app.js";
import { pool } from "../../src/shared/database.js";
import { migrar } from "../../src/shared/migraciones.js";
import { crearPdfTexto } from "../../src/shared/pdf.js";
import { redis } from "../../src/shared/redis.js";
import { xmlExcel } from "../archivoExcel.js";
import { inyectarConLegal } from "../legalFixtures.js";
import { exigirEntornoAsistencia, marcasDeAsistencia } from "./asistenciaFixtures.js";

let app: Awaited<ReturnType<typeof buildApp>>;
const roles = { admin: "admin", docente: "instructor", suplente: "instructor", ana: "agremiado", bruno: "agremiado", externo: "agremiado" };
type Cuenta = keyof typeof roles;
const ids = {} as Record<Cuenta, string>;
const cursos: string[] = [];

before(async () => {
  exigirEntornoAsistencia();
  await migrar(pool);
  app = await buildApp();
  for (const cuenta of Object.keys(roles) as Cuenta[]) {
    ids[cuenta] = (await pool.query<{ id: string }>(`insert into users(name,email,password_hash,role)
      values($1,$2,'sin-clave',$3) returning id::text`, [`HU62 ${cuenta}`, `${randomUUID()}@prueba.local`, roles[cuenta]])).rows[0]!.id;
  }
});

after(async () => {
  try {
    if (cursos.length) {
      await pool.query('delete from "descargasAsistencia" where "usuarioId"=any($1::bigint[])', [Object.values(ids)]);
      await pool.query('delete from reuniones where "claseIdentificador" in (select id from classes where curso_id=any($1::bigint[]))', [cursos]);
      await pool.query('delete from "requisitosCurso" where "cursoId"=any($1::bigint[])', [cursos]);
      await pool.query("delete from classes where curso_id=any($1::bigint[])", [cursos]);
      await pool.query("delete from cursos where id=any($1::bigint[])", [cursos]);
    }
    if (Object.keys(ids).length) await pool.query("delete from users where id=any($1::bigint[])", [Object.values(ids)]);
  } finally {
    try { await app?.close(); } finally { await pool.end(); redis.disconnect(); }
  }
});

async function crearCurso() {
  const curso = (await pool.query<{ id: string }>(`insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,
    tipo_certificado,estado,"modalidadCobro") values($1,$2,$3,10,'HIBRIDA',0,10,'PARTICIPACION','PUBLICADO','GRATUITO') returning id::text`,
  [ids.admin, ids.docente, `HU62 ${randomUUID()}`])).rows[0]!.id;
  cursos.push(curso);
  await pool.query("insert into inscripciones_curso(curso_id,usuario_id) values($1,$2),($1,$3)", [curso, ids.ana, ids.bruno]);
  return curso;
}

async function crearSesion(curso: string, modalidad = "PRESENCIAL", dias = 1) {
  const clase = (await pool.query<{ id: string }>(`insert into classes(curso_id,instructor_id,nombre,fecha,hora_inicio,hora_fin,lugar,modalidad)
    values($1,$2,'Sesión HU62',(now() at time zone 'America/Lima')::date-$3::int,'08:00','09:00','Aula',$4) returning id::text`,
  [curso, ids.docente, dias, modalidad])).rows[0]!.id;
  await pool.query("insert into enrollments(class_id,user_id) values($1,$2),($1,$3)", [clase, ids.ana, ids.bruno]);
  return { clase, ruta: `/api/clases/${clase}/asistencia` };
}

async function emitirConstancia(curso: string, usuario: string) {
  await pool.query(`insert into certificados_curso(curso_id,usuario_id,codigo,tipo,archivo) values($1,$2,$3,'PARTICIPACION',$4)`,
    [curso, usuario, randomUUID(), crearPdfTexto("Constancia de prueba", ["HU62"])]);
}

async function pedir(cuenta: Cuenta, method: "GET" | "PUT" | "PATCH" | "POST" | "DELETE", url: string, esperado: number, payload?: object) {
  const respuesta = await inyectarConLegal(app, { method, url, headers: { authorization: `Bearer ${app.jwt.sign({ sub: ids[cuenta] })}` },
    ...(payload && { payload }) });
  assert.equal(respuesta.statusCode, esperado, `${method} ${url} ${respuesta.rawPayload.subarray(0, 300).toString()}`);
  return respuesta;
}

test("HU-62 · automática por defecto, permiso por sesión y corrección trazable sin sobrescribir el QR", async () => {
  const { clase, ruta } = await crearSesion(await crearCurso());
  await pool.query("insert into attendances(class_id,user_id,created_by,origen) values($1,$2,$3,'QR_PUERTA')", [clase, ids.ana, ids.docente]);
  const original = await marcasDeAsistencia(clase);
  const inicial = (await pedir("docente", "GET", ruta + "/sesion", 200)).json();
  assert.equal(inicial.modo, "AUTOMATICA");
  assert.equal(inicial.puedeEditar, true);
  assert.deepEqual(inicial.registros.map((r: { estado: string }) => r.estado), ["PRESENTE", "AUSENTE"]);
  assert.equal(inicial.registros[0].tieneEvidencia, true);
  const registro = `${ruta}/registros/${ids.ana}`;
  const cambio = { estado: "AUSENTE", motivo: "Se retiró antes de la clase" };
  await pedir("suplente", "GET", ruta + "/sesion", 403);
  await pedir("suplente", "PUT", ruta + "/modo", 403, { modo: "MANUAL" });
  await pedir("suplente", "PATCH", registro, 403, cambio);
  await pedir("ana", "GET", registro + "/historial", 403);
  await pedir("admin", "PATCH", `${ruta}/registros/${ids.externo}`, 404, cambio);
  await pedir("docente", "PUT", ruta + "/manual", 409, { registros: [{ participanteId: ids.ana, estado: "AUSENTE" }] });
  await pedir("docente", "PATCH", registro, 422, { estado: "AUSENTE" });
  await pedir("admin", "PATCH", registro, 422, { ...cambio, motivo: "  " });
  const actual = (await pedir("docente", "PATCH", registro, 200, cambio)).json().registros[0];
  assert.equal(actual.estado, "AUSENTE");
  assert.equal(actual.corregida, true);
  const deshacer = await pedir("docente", "DELETE", `${ruta}/puerta/${original[0]!.id}`, 409);
  assert.equal(deshacer.json().code, "MARCA_NO_RECTIFICABLE");
  assert.deepEqual(await marcasDeAsistencia(clase), original);
  const historial = (await pedir("admin", "GET", registro + "/historial", 200)).json();
  assert.equal(historial.length, 1);
  const [entrada] = historial;
  assert.equal(entrada.anterior, "PRESENTE");
  assert.equal(entrada.nuevo, "AUSENTE");
  assert.equal(entrada.motivo, cambio.motivo);
  assert.equal(entrada.autor, "HU62 docente");
  assert.ok(Number.isFinite(Date.parse(entrada.fecha)));
  assert.ok(entrada.ip);
  const inmutable = /historial de asistencia es inmutable/;
  await assert.rejects(pool.query('update "cambiosAsistencia" set motivo=$2 where "claseId"=$1', [clase, "Alterado"]), inmutable);
  await assert.rejects(pool.query('delete from "cambiosAsistencia" where "claseId"=$1', [clase]), inmutable);
});

test("HU-62 · lista manual atómica, conexión como referencia y alerta de presencia sin evidencia", async () => {
  const curso = await crearCurso();
  const { clase, ruta } = await crearSesion(curso, "AMBAS");
  const reunion = randomUUID();
  await pool.query(`insert into reuniones(identificador,"claseIdentificador","nombreSala",titulo,
    "inicioProgramado","finProgramado",estado,"creadorIdentificador")
    values($1,$2,$3,'Sala HU62',now()-interval '1 day',now()-interval '23 hours','finalizada',$4)`,
  [reunion, clase, randomUUID(), ids.docente]);
  await pool.query(`insert into "conexionesReunion"("reunionIdentificador","usuarioIdentificador","ocupanteJid","entradaEn","salidaEn")
    values($1,$2,'ana',now()-interval '1 day',now()-interval '23 hours')`, [reunion, ids.ana]);
  const manual = (await pedir("docente", "PUT", ruta + "/modo", 200, { modo: "MANUAL" })).json();
  assert.equal(manual.modo, "MANUAL");
  assert.equal(manual.registros[0].tieneEvidencia, true);
  assert.ok(Date.parse(manual.registros[0].conexion.salida) > Date.parse(manual.registros[0].conexion.entrada));
  assert.equal(manual.registros[1].tieneEvidencia, false);
  assert.equal(manual.registros[1].conexion, null);

  const ana = { participanteId: ids.ana, estado: "PRESENTE" };
  const bruno = { participanteId: ids.bruno, estado: "PRESENTE" };
  await pedir("suplente", "PUT", ruta + "/manual", 403, { registros: [ana] });
  await pedir("docente", "PUT", ruta + "/manual", 422, { registros: [ana, ana] });
  await pedir("docente", "PUT", ruta + "/manual", 409, { registros: [ana, bruno] });
  const previa = (await pedir("docente", "GET", ruta + "/sesion", 200)).json();
  assert.equal(previa.registros[0].registrado, false);
  const guardada = (await pedir("docente", "PUT", ruta + "/manual", 200, {
    registros: [ana, { ...bruno, confirmarSinEvidencia: true }]
  })).json();
  assert.equal(guardada.registros[0].estado, "PRESENTE");
  assert.equal(guardada.registros[0].registrado, true);
  assert.equal(guardada.registros[0].corregida, false);
  assert.deepEqual(await marcasDeAsistencia(clase), []);
  const visible = (await pedir("admin", "GET", ruta + "/sesion", 200)).json();
  assert.equal(visible.registros[0].sinEvidencia, false);
  assert.equal(visible.registros[1].sinEvidencia, true);

  // Un reintento de la misma lista no convierte un registro inicial en corrección.
  await pedir("docente", "PUT", ruta + "/manual", 200, {
    registros: [ana, { ...bruno, confirmarSinEvidencia: true }]
  });
  const historial = (await pedir("admin", "GET", ruta + "/registros/" + ids.ana + "/historial", 200)).json();
  assert.equal(historial.length, 1);
  const reporte = "/api/admin/reportes/asistencia-sesiones?filtro=";
  const fila = async (filtro: string) => (await pedir("admin", "GET", reporte + filtro, 200)).json()
    .find((s: { claseId: string }) => s.claseId === clase);
  await pedir("docente", "GET", reporte + "TODAS", 403);
  const resumen = await fila("MANUAL");
  assert.equal(resumen.inscritos, 2);
  assert.equal(resumen.presentesSinEvidencia, 1);
  assert.equal(resumen.corregidos, 0);
  assert.equal(await fila("CORREGIDAS"), undefined);
  await pedir("docente", "PUT", ruta + "/manual", 200, {
    registros: [{ ...ana, estado: "AUSENTE", motivo: "Se retiró" }]
  });
  assert.equal((await fila("CORREGIDAS")).corregidos, 1);
  const planilla = `/api/cursos/${curso}/asistencia/planilla`;
  for (const url of [ruta + "/exportar", planilla]) {
    await pedir("suplente", "GET", url + "/pdf", 403);
    const pdf = await pedir("docente", "GET", url + "/pdf", 200);
    const xlsx = await pedir("admin", "GET", url + "/xlsx", 200);
    assert.equal(pdf.rawPayload.subarray(0, 5).toString(), "%PDF-");
    assert.equal(xlsx.rawPayload.subarray(0, 2).toString(), "PK");
  }
});

test("HU-62 · tope cronológico compartido en el detalle, resumen e historial del colegiado", async () => {
  const curso = await crearCurso();
  const primera = await crearSesion(curso, "PRESENCIAL", 4);
  const segunda = await crearSesion(curso, "VIRTUAL", 3);
  const tercera = await crearSesion(curso, "AMBAS");
  await pool.query("insert into attendances(class_id,user_id,created_by) values($1,$2,$2),($3,$2,$2)",
    [primera.clase, ids.ana, tercera.clase]);
  const cambio = { estado: "JUSTIFICADA", motivo: "Cita médica", tipoJustificacion: "JUSTIFICACION_POSTERIOR" };
  await pedir("admin", "PATCH", `${segunda.ruta}/registros/${ids.ana}`, 200, cambio);
  await pedir("admin", "PATCH", `${primera.ruta}/registros/${ids.ana}`, 200, { ...cambio, tipoJustificacion: "PERMISO_PREVIO" });
  const excluidas = await pool.query('select "claseId" from "faltasExcluidas" where "usuarioId"=$1 and "claseId"=any($2::bigint[])',
    [ids.ana, [primera.clase, segunda.clase]]);
  assert.deepEqual(excluidas.rows, [{ claseId: primera.clase }]);
  const resumen = `/api/cursos/${curso}/mi-asistencia`;
  await pedir("externo", "GET", resumen + "/detalle", 404);
  const detalle = (await pedir("ana", "GET", resumen + "/detalle", 200)).json();
  assert.equal(detalle.topeJustificaciones, 1);
  assert.equal(detalle.porcentaje, 50);
  assert.equal(detalle.sesiones[0].justificacion, "PERMISO_PREVIO");
  assert.equal(detalle.sesiones[1].justificacion, cambio.tipoJustificacion);
  assert.equal(detalle.sesiones[1].motivo, cambio.motivo);
  assert.equal(detalle.sesiones[1].corregida, true);
  assert.equal((await pedir("ana", "GET", resumen, 200)).json().porcentaje, 50);
  const miHistorial = async () => (await pedir("ana", "GET", `/api/colegiados/${ids.ana}/historial`, 200)).json();
  const historial = await miHistorial();
  const ficha = historial.cursos.find((c: { id: string }) => c.id === curso);
  assert.deepEqual(ficha.asistencia, { realizadas: 2, presentes: 1, porcentaje: 50 });
  assert.equal(ficha.sesiones[0].estado, "JUSTIFICADA");
  assert.equal(ficha.sesiones[0].corregida, true);
  assert.equal(ficha.sesiones[0].motivo, cambio.motivo);
  assert.equal(historial.horasAcumuladas.total, 0);
  const configuracion = { porcentaje: 80, notaMinima: null, documentos: false, previoId: null, justificacionesMaximas: 2 };
  await pedir("docente", "PUT", `/api/cursos/${curso}/requisitos/configuracion`, 200, configuracion);
  const ajustado = (await pedir("ana", "GET", resumen + "/detalle", 200)).json();
  assert.equal(ajustado.topeJustificaciones, 2);
  assert.equal(ajustado.porcentaje, 100);
  assert.equal((await pedir("ana", "GET", resumen, 200)).json().presentes, 1);
  await emitirConstancia(curso, ids.ana);
  // Diez horas lectivas del curso menos dos sesiones de una hora justificadas.
  assert.equal((await miHistorial()).horasAcumuladas.total, 8);
});

test("HU-62 · pasadas 48 horas se exige administrador y motivo, una constancia bloquea todo el curso", async () => {
  const curso = await crearCurso();
  const { ruta } = await crearSesion(curso, "VIRTUAL", 4);
  const pasada = await crearSesion(curso, "PRESENCIAL", 3);
  const { token } = emitirTokenQr(pasada.clase, Date.now(), env.QR_SECRET);
  const porQr = await pedir("ana", "POST", "/api/asistencia/marcar", 409, { token });
  assert.equal(porQr.json().code, "ASISTENCIA_BLOQUEADA");
  const enPuerta = await pedir("docente", "POST", pasada.ruta + "/puerta", 409, { participanteId: ids.ana });
  assert.equal(enPuerta.json().code, "ASISTENCIA_BLOQUEADA");
  const registro = `${ruta}/registros/${ids.ana}`;
  const cambio = { estado: "PRESENTE", motivo: "Acta de la clase externa", confirmarSinEvidencia: true };
  const vencida = (await pedir("docente", "GET", ruta + "/sesion", 200)).json();
  assert.equal(vencida.puedeEditar, false);
  assert.ok(vencida.motivoBloqueo);
  await pedir("docente", "PATCH", registro, 409, cambio);
  await pedir("docente", "PUT", ruta + "/modo", 409, { modo: "MANUAL" });
  const habilitada = (await pedir("admin", "GET", ruta + "/sesion", 200)).json();
  assert.equal(habilitada.requiereMotivo, true);
  await pedir("admin", "PATCH", registro, 409, { ...cambio, confirmarSinEvidencia: false });
  await pedir("admin", "PUT", ruta + "/modo", 422, { modo: "MANUAL" });
  await pedir("admin", "PUT", ruta + "/modo", 200, { modo: "MANUAL", motivo: "Acta recibida" });
  await pedir("admin", "PUT", ruta + "/manual", 422, {
    registros: [{ participanteId: ids.ana, estado: "PRESENTE", confirmarSinEvidencia: true }]
  });
  await pedir("admin", "PUT", ruta + "/manual", 200, { registros: [{ participanteId: ids.ana, ...cambio }] });

  await emitirConstancia(curso, ids.bruno);
  assert.equal((await pedir("admin", "GET", ruta + "/sesion", 200)).json().puedeEditar, false);
  await pedir("admin", "PATCH", registro, 409, { estado: "AUSENTE", motivo: "Error" });
  await pedir("admin", "PUT", ruta + "/manual", 409, { registros: [{ participanteId: ids.ana, estado: "AUSENTE", motivo: "Error" }] });
  await pedir("admin", "PUT", ruta + "/modo", 409, { modo: "AUTOMATICA", motivo: "Error" });
});

test("HU-62 · valida tipo y tamaño, protege el sustento y lo purga sin borrar la decisión", async () => {
  const curso = await crearCurso();
  const { ruta } = await crearSesion(curso);
  const registro = `${ruta}/registros/${ids.ana}`;
  const justificacion = { estado: "JUSTIFICADA", motivo: "Permiso autorizado", tipoJustificacion: "PERMISO_PREVIO" };
  const adjuntar = (pdf: Buffer) => ({ ...justificacion, sustento: { archivo: "permiso.pdf", contenidoBase64: pdf.toString("base64") } });
  await pedir("docente", "PATCH", registro, 422, { estado: "JUSTIFICADA", motivo: "Viaje" });
  await pedir("docente", "PATCH", registro, 422, adjuntar(Buffer.from("no es un PDF")));
  const limite = 5 * 1024 * 1024;
  const plantilla = crearPdfTexto("Permiso", ["Documento sintético"]);
  const pdf = Buffer.concat([plantilla.subarray(0, -6), Buffer.alloc(limite - plantilla.length, " "), plantilla.subarray(-6)]);
  await pedir("docente", "PATCH", registro, 422, adjuntar(Buffer.concat([pdf, Buffer.from("\n")])));
  await pedir("docente", "PATCH", registro, 200, adjuntar(pdf));

  const historial = async () => (await pedir("docente", "GET", registro + "/historial", 200)).json()
    .find((c: { nuevo: string }) => c.nuevo === "JUSTIFICADA");
  const { sustentoId } = await historial();
  assert.ok(sustentoId);
  const descarga = `${registro}/sustentos/${sustentoId}`;
  await pedir("suplente", "GET", descarga, 403);
  await pedir("ana", "GET", descarga, 403);
  await pedir("admin", "GET", `${ruta}/registros/${ids.bruno}/sustentos/${sustentoId}`, 404);
  const archivo = await pedir("docente", "GET", descarga, 200);
  assert.match(String(archivo.headers["cache-control"]), /no-store/);
  assert.equal(archivo.headers["content-type"], "application/pdf");
  assert.ok(archivo.rawPayload.equals(pdf));
  const personal = await pedir("ana", "GET", `/api/cursos/${curso}/mi-asistencia/detalle`, 200);
  assert.doesNotMatch(personal.body, /sustento|contenidoBase64|"ip"/);

  await pool.query(`update cursos set estado='CERRADO',"cerradoEn"=now()-interval '2 months' where id=$1`, [curso]);
  await purgarSustentos();
  await pedir("admin", "GET", descarga, 200);
  await pool.query(`update cursos set "cerradoEn"=now()-interval '3 months 1 day' where id=$1`, [curso]);
  await pedir("admin", "GET", descarga, 404);
  await purgarSustentos();
  const restantes = await pool.query('select 1 from "sustentosAsistencia" where "cambioId"=$1', [sustentoId]);
  assert.equal(restantes.rowCount, 0);
  const despues = await historial();
  assert.equal(despues.motivo, justificacion.motivo);
  assert.ok(!despues.sustentoId);
});

test("HU-62 · el modo manual conserva las marcas virtuales como referencia y acepta justificación con imagen", async () => {
  const { clase, ruta } = await crearSesion(await crearCurso(), "VIRTUAL");
  await pedir("docente", "PUT", ruta + "/modo", 200, { modo: "MANUAL" });
  await pool.query("insert into attendances(class_id,user_id,created_by,origen) values($1,$2,$3,'VIRTUAL')", [clase, ids.ana, ids.docente]);
  const lista = (await pedir("docente", "GET", ruta + "/sesion", 200)).json();
  assert.equal(lista.registros[0].estado, "AUSENTE");
  const justificada = { participanteId: ids.bruno, estado: "JUSTIFICADA", motivo: "Permiso previo" };
  await pedir("docente", "PUT", ruta + "/manual", 422, { registros: [justificada] });
  const imagen = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const listaManual = { registros: [
    { participanteId: ids.ana, estado: "AUSENTE" },
    { ...justificada, tipoJustificacion: "PERMISO_PREVIO", sustento: { archivo: "permiso.png", contenidoBase64: imagen } }
  ] };
  await pedir("docente", "PUT", ruta + "/manual", 200, listaManual);
  const respuesta = await pedir("docente", "PUT", ruta + "/manual", 200, listaManual);
  const [ana, bruno] = respuesta.json().registros;
  assert.equal(ana.registrado, true);
  assert.equal(bruno.estado, "JUSTIFICADA");
  assert.equal(bruno.corregida, false);
  assert.equal(bruno.medio, "PERMISO_PREVIO");
  assert.equal((await marcasDeAsistencia(clase))[0]?.origen, "VIRTUAL");
  const registro = `${ruta}/registros/${ids.bruno}`;
  const historial = (await pedir("docente", "GET", registro + "/historial", 200)).json();
  const id = historial.find((c: { nuevo: string }) => c.nuevo === "JUSTIFICADA").sustentoId;
  const archivo = await pedir("admin", "GET", `${registro}/sustentos/${id}`, 200);
  assert.equal(archivo.headers["content-type"], "image/png");
});

test("HU-62 · el historial no adelanta faltas de sesiones futuras y conserva el pase de lista al volver al modo automático", async () => {
  const curso = await crearCurso();
  const { ruta } = await crearSesion(curso);
  await crearSesion(curso, "VIRTUAL", -1);
  await pedir("docente", "PUT", ruta + "/modo", 200, { modo: "MANUAL" });
  await pedir("docente", "PUT", ruta + "/manual", 200, {
    registros: [{ participanteId: ids.ana, estado: "PRESENTE", confirmarSinEvidencia: true }]
  });
  await pedir("docente", "PUT", ruta + "/modo", 200, { modo: "AUTOMATICA" });
  const detalle = (await pedir("ana", "GET", `/api/cursos/${curso}/mi-asistencia/detalle`, 200)).json();
  assert.equal(detalle.sesiones.length, 1);
  assert.equal(detalle.sesiones[0].estado, "PRESENTE");
  assert.equal(detalle.porcentaje, 100);
});

test("HU-63 · la sesión distingue hora y medio originales, la planilla cruza inscritos y sesiones y se auditan las descargas", async () => {
  const curso = await crearCurso();
  const final = await crearSesion(curso, "VIRTUAL", 1);
  const inicio = await crearSesion(curso, "PRESENCIAL", 3);
  const intermedia = await crearSesion(curso, "AMBAS", 2);
  const cancelada = await crearSesion(curso);
  await pool.query("update classes set estado='CANCELADA',nombre='Omitida',\"motivoCancelacion\"='Reprogramación' where id=$1", [cancelada.clase]);
  await pool.query("update cursos set titulo='Didáctica HU63' where id=$1", [curso]);
  await pool.query("update users set dni='78469123',name='=Prueba HU63' where id=$1", [ids.ana]);
  try {
    await pool.query(`insert into attendances(class_id,user_id,created_by,origen,timestamp_lima)
      values ($1,$4,$6,'QR','2026-01-05 08:11:03'),($1,$5,$6,'QR_PUERTA','2026-01-05 08:12:04'),
      ($2,$5,$6,'DNI','2026-01-06 08:23:05'),($3,$5,$6,'VIRTUAL','2026-01-07 08:34:06')`,
    [inicio.clase, intermedia.clase, final.clase, ids.ana, ids.bruno, ids.docente]);
    await pedir("admin", "PATCH", intermedia.ruta + "/registros/" + ids.ana, 200,
      { estado: "JUSTIFICADA", tipoJustificacion: "PERMISO_PREVIO", motivo: "Motivo privado" });
    await pedir("docente", "PATCH", final.ruta + "/registros/" + ids.bruno, 200,
      { estado: "AUSENTE", motivo: "Motivo privado" });
    for (const [sesion, marcas] of [[inicio, ["QR en el aula", "QR en la puerta", "08:11:03", "08:12:04"]],
      [intermedia, ["DNI en la puerta", "08:23:05", "Justificada*"]],
      [final, ["Sala virtual", "08:34:06", "Ausente*"]]] as const) {
      const respuesta = await pedir("docente", "GET", sesion.ruta + "/exportar/xlsx", 200);
      assert.equal(respuesta.headers["content-disposition"], `attachment; filename="asistencia-${sesion.clase}.xlsx"`);
      const xml = xmlExcel(respuesta.rawPayload);
      for (const dato of [...marcas, "Didáctica HU63", "Sesión HU62", "****9123", "=Prueba HU63"]) assert.ok(xml.includes(dato), dato);
      assert.doesNotMatch(xml, /78469123|Motivo privado|<f(?:\s|>)/);
    }
    const ruta = `/api/cursos/${curso}/asistencia/planilla/`;
    const planilla = await pedir("admin", "GET", ruta + "xlsx", 200);
    assert.equal(planilla.headers["content-disposition"], `attachment; filename="planilla-${curso}.xlsx"`);
    const xml = xmlExcel(planilla.rawPayload);
    assert.doesNotMatch(xml, /78469123|Motivo privado|Omitida|<f(?:\s|>)/);
    for (const texto of ["****9123", "Didáctica HU63", "J*", "A*"]) assert.ok(xml.includes(texto), texto);
    assert.match(xml, /<v>0\.5<\/v>/); // P, J excluida, A
    const pdf = await pedir("docente", "GET", ruta + "pdf", 200);
    assert.equal(pdf.headers["content-disposition"], `attachment; filename="planilla-${curso}.pdf"`);
    const descargas = await pool.query(`select "usuarioId",archivo,fecha from "descargasAsistencia"
      where archivo=any($1::text[]) order by id`, [[`planilla-${curso}.xlsx`, `planilla-${curso}.pdf`, `asistencia-${inicio.clase}.xlsx`]]);
    assert.deepEqual(descargas.rows.map(d => d.usuarioId), [ids.docente, ids.admin, ids.docente]);
    assert.ok(descargas.rows.every(d => d.fecha instanceof Date));
  } finally {
    await pool.query("update users set dni=null,name='HU62 ana' where id=$1", [ids.ana]);
  }
});

test("HU-63 · permisos por recurso, formatos y vacíos sin archivo ni auditoría de éxito", async () => {
  const curso = await crearCurso();
  const sesion = await crearSesion(curso);
  await pool.query("delete from enrollments where class_id=$1", [sesion.clase]);
  await pool.query("delete from inscripciones_curso where curso_id=$1", [curso]);
  for (const base of [sesion.ruta + "/exportar/", `/api/cursos/${curso}/asistencia/planilla/`]) {
    await pedir("ana", "GET", base + "pdf", 403);
    await pedir("suplente", "GET", base + "xlsx", 403);
    await pedir("admin", "GET", base + "csv", 422);
    const vacia = await pedir("docente", "GET", base + "pdf", 409);
    assert.equal(vacia.json().code, "SIN_REGISTROS");
    assert.equal(vacia.headers["content-disposition"], undefined);
  }
  const auditoria = await pool.query('select 1 from "descargasAsistencia" where archivo=any($1::text[])',
    [[`asistencia-${sesion.clase}.pdf`, `planilla-${curso}.pdf`, `asistencia-${sesion.clase}.xlsx`, `planilla-${curso}.xlsx`]]);
  assert.equal(auditoria.rowCount, 0);
});

test("HU-63 · la asignación por sesión es independiente del curso y el pase manual respeta el tope configurado", async () => {
  const curso = await crearCurso();
  const planilla = `/api/cursos/${curso}/asistencia/planilla/xlsx`;
  await pedir("admin", "GET", planilla, 409);
  const { ruta, clase } = await crearSesion(curso, "VIRTUAL");
  await pool.query("update classes set instructor_id=$1 where id=$2", [ids.suplente, clase]);
  await pedir("suplente", "PUT", ruta + "/modo", 200, { modo: "MANUAL" });
  await pedir("suplente", "PUT", ruta + "/manual", 200, {
    registros: [{ participanteId: ids.ana, estado: "PRESENTE", confirmarSinEvidencia: true }]
  });
  await pedir("docente", "GET", ruta + "/exportar/pdf", 403);
  await pedir("suplente", "GET", planilla, 403);
  const sesion = xmlExcel((await pedir("suplente", "GET", ruta + "/exportar/xlsx", 200)).rawPayload);
  assert.match(sesion, />Manual</);
  assert.match(sesion, />\d\d:\d\d:\d\d</);
  assert.match(sesion, />Presente</);
  assert.match(sesion, />Ausente</);
  const siguiente = await crearSesion(curso, "AMBAS");
  await pedir("docente", "PATCH", siguiente.ruta + "/registros/" + ids.ana, 200,
    { estado: "JUSTIFICADA", tipoJustificacion: "PERMISO_PREVIO", motivo: "Permiso" });
  const descargar = async () => xmlExcel((await pedir("docente", "GET", planilla, 200)).rawPayload);
  assert.match(await descargar(), /<c r="E6"[^>]*><v>1<\/v>/);
  await pedir("docente", "PUT", `/api/cursos/${curso}/requisitos/configuracion`, 200,
    { porcentaje: 80, notaMinima: null, documentos: false, previoId: null, justificacionesMaximas: 0 });
  assert.match(await descargar(), /<c r="E6"[^>]*><v>0\.5<\/v>/);
});
