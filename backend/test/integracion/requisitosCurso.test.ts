<<<<<<< HEAD
import { inyectarConLegal } from "../legalFixtures.js";
=======
import { crearPdfTexto } from '../../src/shared/pdf.js';
import { prepararPadron } from './padronPrueba.js';
>>>>>>> main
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
  inyectarConLegal(app, { method: metodo, url: ruta, headers: { authorization: `Bearer ${app.jwt.sign({ sub: personas[persona] })}` }, ...(payload && { payload }) });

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
    await pool.query('delete from "previosCurso" where "cursoId"=any($1::bigint[])', [cursos]);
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

  const nivel = await crearCursoCadena('Especialización', 2);
  assert.equal((await asignar(nivel, presencial)).statusCode, 200);
  assert.equal((await asignar(presencial, null)).statusCode, 409);
  for (const persona of [3, 4]) {
    const ficha = (await pedir(persona, 'GET', `/api/cursos/${nivel}/requisitos`)).json();
    assert.equal(ficha.previo.completado, persona === 3);
    assert.equal((await pedir(persona, 'POST', `/api/cursos/${nivel}/inscribirme`, {})).statusCode, persona === 3 ? 201 : 409);
  }
});

async function crearCursoCadena(titulo: string, instructor = 1) {
  const { rows } = await pool.query<{ id: string }>(`insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,
    tipo_certificado,estado,"modalidadCobro") values($1,$2,$3,8,'PRESENCIAL',0,12,'PARTICIPACION','PUBLICADO','GRATUITO') returning id::text`,
  [personas[0], personas[instructor], titulo]);
  const id = rows[0]!.id;
  cursos.push(id);
  return id;
}

const rutaPrevio = (id: string) => `/api/admin/cursos/${id}/previo`;
const asignar = (id: string, previoId: string | null, persona = 0) => pedir(persona, 'PUT', rutaPrevio(id), { previoId });

test('HU-38: el administrador encadena ofertas sin cambiar la evaluación ni las inscripciones existentes', async () => {
  const base = await crearCursoCadena('Fundamentos', 2);
  const destino = await crearCursoCadena('Aplicaciones');
  const ruta = `/api/cursos/${destino}`;
  const inscribir = (titular: number) => pedir(titular, 'POST', ruta + '/inscribirme', {});
  assert.equal((await inscribir(4)).statusCode, 201);
  for (const persona of [1, 3]) {
    assert.equal((await pedir(persona, 'GET', rutaPrevio(destino))).statusCode, 403);
    assert.equal((await asignar(destino, base, persona)).statusCode, 403);
  }
  const oferta = await pedir(0, 'GET', rutaPrevio(destino));
  assert.equal(oferta.statusCode, 200, oferta.body);
  assert.ok(oferta.json().disponibles.some((item: { id: string }) => item.id === base));
  assert.equal((await asignar(destino, base)).statusCode, 200);
  assert.equal((await pedir(0, 'GET', rutaPrevio(destino))).json().previoId, base);
  assert.equal((await pedir(0, 'GET', ruta)).json().requisitosConfigurados, false);
  assert.equal((await inscribir(4)).statusCode, 200);
  const bloqueo = await inscribir(3);
  assert.equal(bloqueo.statusCode, 409);
  assert.equal(bloqueo.json().code, 'CURSO_PREVIO_PENDIENTE');
  assert.match(bloqueo.json().message, /Fundamentos/);
  assert.equal((await pool.query('select 1 from inscripciones_curso where curso_id=$1 and usuario_id=$2', [destino, personas[3]])).rowCount, 0);
  const politica = { porcentaje: 87, notaMinima: null, documentos: true, previoId: base };
  const configuracion = ruta + '/requisitos/configuracion';
  assert.equal((await pedir(1, 'GET', configuracion)).json().previoAdministrado, true);
  assert.equal((await pedir(1, 'PUT', configuracion, politica)).statusCode, 200);
  assert.equal((await pedir(1, 'PUT', configuracion, { ...politica, previoId: null })).statusCode, 409);
  assert.equal((await asignar(destino, null)).statusCode, 200);
  assert.deepEqual((await pedir(1, 'GET', configuracion)).json().requisitos, { ...politica, previoId: null });
  assert.equal((await inscribir(3)).statusCode, 201);
});

test('HU-38: impide ciclos directos, indirectos y simultáneos sin perder los vínculos válidos', async () => {
  const a = await crearCursoCadena('Primer nivel');
  const b = await crearCursoCadena('Segundo nivel');
  const c = await crearCursoCadena('Tercer nivel');
  const borrador = await crearCursoCadena('Borrador');
  await pool.query("update cursos set estado='BORRADOR' where id=$1", [borrador]);
  assert.equal((await asignar(a, borrador)).statusCode, 422);
  assert.equal((await asignar(a, a)).statusCode, 422);
  assert.equal((await asignar(a, '9999999999')).statusCode, 422);
  assert.equal((await asignar(b, a)).statusCode, 200);
  assert.equal((await asignar(c, b)).statusCode, 200);
  const desdeInstructor = await pedir(1, 'PUT', `/api/cursos/${a}/requisitos/configuracion`,
    { porcentaje: 80, notaMinima: null, documentos: false, previoId: c });
  assert.equal(desdeInstructor.json().code, 'CURSO_PREVIO_INVALIDO');
  const ciclo = await asignar(a, c);
  assert.equal(ciclo.statusCode, 422);
  assert.match(ciclo.json().message, /ciclo|circular/i);
  assert.equal((await pedir(0, 'GET', rutaPrevio(c))).json().previoId, b);
  assert.equal((await asignar(b, null)).statusCode, 200);
  const opuestas = await Promise.all([asignar(a, b), asignar(b, a)]);
  assert.deepEqual(opuestas.map(r => r.statusCode).sort(), [200, 422]);
});

test('HU-45: entrega privada, nota y comentario, con efecto en avance y certificación', async () => {
  const id = await crearCursoCadena('Trabajo final');
  const ruta = '/api/cursos/' + id;
  const requisitos = ruta + '/requisitos';
  const configurar = requisitos + '/configuracion';
  const trabajos = ruta + '/trabajos';
  const entrega = trabajos + '/' + personas[3];
  const politica = { porcentaje: 80, documentos: false, previoId: null, notaMinima: null,
    trabajo: { plazo: new Date(Date.now() + 86400000).toISOString(), notaMinima: 14 } };
  const archivo = crearPdfTexto('Entrega', ['Conclusiones']);
  const subir = (persona: number, pdf: Buffer) => pedir(persona, 'POST', trabajos, { contenidoBase64: pdf.toString('base64') });
  const guardado = await pedir(1, 'PUT', configurar, politica);
  assert.equal(guardado.statusCode, 200, guardado.body);
  assert.equal((await pedir(3, 'GET', trabajos)).statusCode, 403);
  await pool.query('insert into inscripciones_curso(curso_id,usuario_id) values($1,$2),($1,$3)', [id, personas[3], personas[4]]);
  const sesion = (await pool.query(`insert into classes(curso_id,instructor_id,nombre,fecha,hora_inicio,hora_fin,lugar)
    values($1,$2,'Final',(now() at time zone 'America/Lima')::date-1,'08:00','09:00','Aula') returning id`, [id, personas[1]])).rows[0].id;
  for (const persona of [3, 4]) {
    await pool.query('insert into enrollments(class_id,user_id) values($1,$2)', [sesion, personas[persona]]);
    await pool.query('insert into attendances(class_id,user_id,created_by) values($1,$2,$3)', [sesion, personas[persona], personas[1]]);
  }
  const avance = async (persona: number) => (await pedir(persona, 'GET', requisitos)).json().avance;
  assert.equal((await avance(3)).pendientes[0].tipo, 'TRABAJO');
  for (const invalido of [Buffer.from('texto'), Buffer.from('%PDF-1.4\narchivo falso\n%%EOF')]) {
    const fallo = await subir(3, invalido);
    assert.equal(fallo.statusCode, 422);
    assert.match(fallo.json().message, /PDF/);
  }
  const grande = await subir(3, Buffer.alloc(5242881));
  assert.equal(grande.statusCode, 413);
  assert.match(grande.json().message, /5 MB/);
  const simultaneas = await Promise.all([subir(3, archivo), subir(3, archivo)]);
  assert.deepEqual(simultaneas.map(r => r.statusCode).sort(), [201, 409]);
  const anterior = { porcentaje: 80, documentos: false, previoId: null, notaMinima: null };
  assert.equal((await pedir(1, 'PUT', configurar, anterior)).json().trabajo.notaMinima, 14);
  const propia = await pedir(3, 'GET', trabajos);
  assert.equal(propia.headers['cache-control'], 'private, no-store');
  assert.equal(propia.json().entregas[0].estado, 'ENTREGADO');
  assert.deepEqual((await pedir(4, 'GET', trabajos)).json().entregas, []);
  assert.equal((await pedir(2, 'GET', trabajos)).statusCode, 403);
  assert.equal((await pedir(0, 'GET', trabajos)).statusCode, 403);
  for (const intruso of [0, 2, 4]) assert.equal((await pedir(intruso, 'GET', entrega + '/pdf')).statusCode, 403);
  const pdf = await pedir(1, 'GET', entrega + '/pdf');
  assert.deepEqual(pdf.rawPayload, archivo);
  assert.match(pdf.headers['content-disposition'] as string, /attachment/);
  assert.equal((await pedir(1, 'PUT', configurar, { ...politica, trabajo: null })).statusCode, 409);
  const calificar = (persona: number, nota: number, comentario = 'Muy buen análisis.') =>
    pedir(persona, 'PUT', entrega + '/calificacion', { nota, comentario });
  for (const intruso of [0, 2, 3]) assert.equal((await calificar(intruso, 18)).statusCode, 403);
  assert.equal((await calificar(1, 21)).statusCode, 422);
  assert.equal((await calificar(1, 14, '  ')).statusCode, 422);
  assert.equal((await avance(3)).cumple, false);
  const cerrar = () => pedir(0, 'POST', ruta + '/cerrar', { excepciones: [] });
  assert.equal((await cerrar()).json().code, 'TRABAJOS_SIN_CALIFICAR');
  assert.equal((await calificar(1, 14)).statusCode, 200);
  assert.equal((await cerrar()).json().code, 'PLAZO_TRABAJO_ABIERTO');
  assert.equal((await calificar(1, 15)).statusCode, 409);
  assert.equal((await avance(3)).cumple, true);
  assert.equal((await subir(4, archivo)).statusCode, 201);
  assert.equal((await pedir(1, 'GET', trabajos)).json().entregas.length, 2);
  await pool.query(`update "requisitosCurso" set "plazoTrabajo"=now()-interval '1 second' where "cursoId"=$1`, [id]);
  assert.equal((await pedir(1, 'PUT', trabajos + '/' + personas[4] + '/calificacion', { nota: 12.5, comentario: 'Revisa la conclusión.' })).statusCode, 200);
  assert.equal((await avance(4)).cumple, false);
  const cierre = await pedir(0, 'POST', ruta + '/cerrar', { excepciones: [] });
  assert.equal(cierre.json().emitidos, 1, cierre.body);
  const resultado = (await pedir(3, 'GET', trabajos)).json().entregas;
  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].estado, 'CALIFICADO');
  assert.equal(resultado[0].nota, 14);
  assert.equal(resultado[0].comentario, 'Muy buen análisis.');
  assert.equal((await avance(3)).completado, true);
  assert.equal((await avance(4)).completado, false);
});

test('HU-45: la fecha del servidor y la inscripción controlan la entrega', async () => {
  const id = await crearCursoCadena('Plazo final');
  const ruta = '/api/cursos/' + id;
  const enviar = () => pedir(3, 'POST', ruta + '/trabajos', { contenidoBase64: crearPdfTexto('Entrega', ['Texto']).toString('base64') });
  const politica = { porcentaje: 80, documentos: false, previoId: null, notaMinima: null,
    trabajo: { plazo: new Date(Date.now() + 86400000).toISOString(), notaMinima: 11 } };
  assert.equal((await pedir(1, 'PUT', ruta + '/requisitos/configuracion', politica)).statusCode, 200);
  assert.equal((await enviar()).statusCode, 403);
  await pool.query('insert into inscripciones_curso(curso_id,usuario_id) values($1,$2)', [id, personas[3]]);
  await pool.query(`update cursos set "estadoConvocatoria"='POSTERGADA' where id=$1`, [id]);
  assert.equal((await pedir(3, 'GET', ruta + '/trabajos')).statusCode, 403);
  assert.equal((await enviar()).statusCode, 403);
  await pool.query(`update cursos set "estadoConvocatoria"='PENDIENTE' where id=$1`, [id]);
  await pool.query(`update "requisitosCurso" set "plazoTrabajo"=now()-interval '1 second' where "cursoId"=$1`, [id]);
  const tarde = await enviar();
  assert.equal(tarde.statusCode, 409);
  assert.match(tarde.json().message, /plazo/i);
  assert.deepEqual((await pedir(3, 'GET', ruta + '/trabajos')).json().entregas, []);
});
