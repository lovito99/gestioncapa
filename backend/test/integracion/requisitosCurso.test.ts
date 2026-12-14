import { prepararPadron } from './padronPrueba.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { buildApp } from '../../src/app.js';
import { pool } from '../../src/shared/database.js';
import { migrar } from '../../src/shared/migraciones.js';
import { redis } from '../../src/shared/redis.js';

let app: Awaited<ReturnType<typeof buildApp>>;
const personas: string[] = [];
const cursos: string[] = [];
let curso: string;
let siguiente: string;
let pdf: string;
let video: string;
const pedir = (persona: number, metodo: 'GET' | 'PUT' | 'POST', ruta: string, payload?: object) =>
  app.inject({ method: metodo, url: ruta, headers: { authorization: `Bearer ${app.jwt.sign({ sub: personas[persona] })}` }, ...(payload && { payload }) });

let retirarPadron: (() => Promise<void>) | undefined;
before(async () => {
  await migrar(pool);
  app = await buildApp();
  const marca = randomUUID();
  for (const [indice, rol] of ['admin', 'instructor', 'instructor', 'agremiado', 'agremiado'].entries()) {
    personas.push((await pool.query<{ id: string }>(`insert into users(name,email,password_hash,role)
      values($1,$2,'prueba',$3) returning id::text`, [`Persona ${indice}`, `${marca}-${indice}@prueba.local`, rol])).rows[0]!.id);
  }
  for (const titulo of ['Previo', 'Siguiente']) {
    cursos.push((await pool.query<{ id: string }>(`insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,
      tipo_certificado,estado,"avanceMedido", "modalidadCobro") values($1,$2,$3,10,'GRABADO',0,10,'PARTICIPACION','PUBLICADO',true,'GRATUITO') returning id::text`,
    [personas[0], personas[1], `${titulo} ${marca}`])).rows[0]!.id);
  }
  [curso, siguiente] = cursos as [string, string];
  await pool.query(`insert into inscripciones_curso(curso_id,usuario_id) values($1,$2),($1,$3)`, [curso, personas[3], personas[4]]);
  const modulo = (await pool.query<{ id: string }>(`insert into modulos_curso(curso_id,titulo,orden) values($1,'Contenido',1) returning id::text`, [curso])).rows[0]!.id;
  const materiales = (await pool.query<{ id: string }>(`insert into materiales_curso(modulo_id,titulo,tipo,archivo,url,obligatorio,"duracionMs")
    values($1,'Guía','PDF','%PDF-1'::bytea,null,true,null),($1,'Video','VIDEO',null,'https://example.invalid/video.mp4',true,100000) returning id::text`, [modulo])).rows;
  [pdf, video] = materiales.map(material => material.id) as [string, string];
  retirarPadron = await prepararPadron(personas);
});

after(async () => {
  await retirarPadron?.();
  try {
    await pool.query('delete from "requisitosCurso" where "cursoId"=any($1::bigint[])', [cursos]);
    await pool.query('delete from classes where curso_id=any($1::bigint[])', [cursos]);
    await pool.query('delete from cursos where id=any($1::bigint[])', [cursos]);
    await pool.query('delete from users where id=any($1::bigint[])', [personas]);
  } finally {
    await app?.close();
    redis.disconnect();
    await pool.end();
  }
});

test('configura un grabado, muestra los pendientes y habilita certificado y curso siguiente al evaluar', async () => {
  const configuracion = { porcentaje: 80, notaMinima: null, documentos: true, previoId: null };
  const ruta = `/api/cursos/${curso}/requisitos/configuracion`;
  assert.equal((await pedir(2, 'PUT', ruta, configuracion)).statusCode, 403);
  assert.equal((await pedir(1, 'PUT', ruta, { ...configuracion, porcentaje: 91 })).statusCode, 422);
  const guardada = await pedir(1, 'PUT', ruta, configuracion);
  assert.equal(guardada.statusCode, 200, guardada.body);
  assert.equal((await pedir(1, 'PUT', `/api/cursos/${siguiente}/requisitos/configuracion`, { ...configuracion, documentos: false, previoId: curso })).statusCode, 200);
  assert.equal((await pedir(1, 'PUT', ruta, { ...configuracion, previoId: siguiente })).statusCode, 422);
  assert.equal((await pedir(3, 'POST', `/api/cursos/${siguiente}/inscribirme`, {})).json().code, 'CURSO_PREVIO_PENDIENTE');
  const avance = `/api/cursos/${curso}/requisitos`;
  assert.deepEqual((await pedir(3, 'GET', avance)).json().avance.pendientes.map((dato: { tipo: string }) => dato.tipo), ['VIDEO', 'DOCUMENTOS']);
  const reproduccion = `/api/cursos/${curso}/avance/materiales/${video}`;
  const inicio = await pedir(3, 'POST', `${reproduccion}/reproducir`);
  assert.equal(inicio.statusCode, 200, inicio.body);
  const { sesionId } = inicio.json();
  for (let secuencia = 1; secuencia <= 8; secuencia++) {
    await pool.query(`update "sesionesAvance" set "iniciadaEn"=clock_timestamp()-interval '100 seconds',
      "observadaEn"=clock_timestamp()-interval '11 seconds' where id=$1`, [sesionId]);
    const hastaMs = secuencia * 10000;
    const reporte = await pedir(3, 'POST', `${reproduccion}/progreso`, { sesionId, secuencia, desdeMs: hastaMs - 10000, hastaMs, posicionMs: hastaMs });
    assert.equal(reporte.statusCode, 200, reporte.body);
    assert.equal(Boolean(reporte.json().completadaEn), secuencia === 8);
  }
  const evaluacion = `/api/cursos/${curso}/evaluar-inscripcion`;
  assert.equal((await pedir(0, 'POST', evaluacion, { agremiadoId: personas[3] })).statusCode, 409);
  assert.equal((await pedir(3, 'POST', `/api/cursos/${curso}/avance/materiales/${pdf}/visto`, {})).statusCode, 200);
  assert.deepEqual((await pedir(3, 'GET', avance)).json().avance.pendientes, []);
  assert.equal((await pedir(4, 'GET', avance)).json().avance.pendientes.length, 2);
  const evaluada = await pedir(0, 'POST', evaluacion, { agremiadoId: personas[3] });
  assert.equal(evaluada.statusCode, 200, evaluada.body);
  const resumen = (await pedir(3, 'GET', avance)).json();
  assert.equal(resumen.avance.completado, true);
  assert.equal(resumen.siguientes[0].id, siguiente);
  assert.match(evaluada.json().codigo, /^CPPP-/);
  assert.equal((await pedir(3, 'POST', `/api/cursos/${siguiente}/inscribirme`, {})).statusCode, 201);
  assert.equal((await pedir(3, 'GET', `/api/cursos/${siguiente}/requisitos`)).json().avance.completado, false);
  assert.equal((await pedir(4, 'POST', `/api/cursos/${siguiente}/inscribirme`, {})).statusCode, 409);
});

test('al cerrar un curso con sesiones solo completa a quienes alcanzan la asistencia y la nota configuradas', async () => {
  const presencial = (await pool.query<{ id: string }>(`insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,
    tipo_certificado,estado,"modalidadCobro") values($1,$2,'Curso presencial',10,'PRESENCIAL',0,10,'PARTICIPACION','PUBLICADO','GRATUITO') returning id::text`,
  [personas[0], personas[1]])).rows[0]!.id;
  cursos.push(presencial);
  const ruta = `/api/cursos/${presencial}/requisitos/configuracion`;
  const politica = { porcentaje: 80, notaMinima: 16, documentos: false, previoId: null };
  assert.equal((await pedir(1, 'PUT', ruta, politica)).statusCode, 200);
  await pool.query('insert into inscripciones_curso(curso_id,usuario_id) values($1,$2),($1,$3)', [presencial, personas[3], personas[4]]);
  const sesiones = (await pool.query<{ id: string }>(`insert into classes(curso_id,instructor_id,nombre,fecha,hora_inicio,hora_fin,lugar,estado)
    select $1,$2,'Sesión '||dia,(now() at time zone 'America/Lima')::date-dia,'08:00','09:00','Aula','PROGRAMADA'
    from generate_series(1,5) dia returning id::text`, [presencial, personas[1]])).rows.map(sesion => sesion.id);
  for (const [persona, asistencias] of [[personas[3], sesiones.slice(0, 4)], [personas[4], sesiones]] as const) {
    await pool.query(`insert into enrollments(class_id,user_id) select unnest($1::bigint[]),$2`, [sesiones, persona]);
    await pool.query(`insert into attendances(class_id,user_id,created_by,timestamp_lima)
      select unnest($1::bigint[]),$2,$3,now()`, [asistencias, persona, personas[1]]);
  }
  const examen = (await pool.query<{ id: string }>(`insert into evaluaciones("cursoId",titulo,oficial,preguntas,"notaMinima","intentosMaximos","publicadaEn")
    values($1,'Salida oficial',true,'[{}]',16,2,now()) returning id::text`, [presencial])).rows[0]!.id;
  for (const [persona, nota] of [[personas[3], 16], [personas[4], 15]] as const) {
    await pool.query(`insert into "intentosEvaluacion"("evaluacionId","cursoId","usuarioId","operacionId","respuestasHash",numero,nota)
      values($1,$2,$3,$4,repeat('a',64),1,$5)`, [examen, presencial, persona, randomUUID(), nota]);
  }
  assert.equal((await pedir(1, 'PUT', ruta, { ...politica, notaMinima: 15 })).json().code, 'NOTA_EXAMEN_PUBLICADO');
  assert.equal((await pedir(3, 'GET', `/api/cursos/${presencial}/requisitos`)).json().avance.cumple, true);
  assert.deepEqual((await pedir(4, 'GET', `/api/cursos/${presencial}/requisitos`)).json().avance.pendientes.map((dato: { tipo: string }) => dato.tipo), ['EXAMEN']);
  const cierre = await pedir(0, 'POST', `/api/cursos/${presencial}/cerrar`, { excepciones: [] });
  assert.equal(cierre.statusCode, 200, cierre.body);
  assert.equal(cierre.json().emitidos, 1);
  assert.equal((await pedir(3, 'GET', `/api/cursos/${presencial}/requisitos`)).json().avance.completado, true);
  assert.equal((await pedir(4, 'GET', `/api/cursos/${presencial}/requisitos`)).json().avance.completado, false);
  assert.equal((await pedir(1, 'PUT', ruta, politica)).statusCode, 409);
});
