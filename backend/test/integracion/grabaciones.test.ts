import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { procesarLeccionesYoutube } from '../../src/jobs/procesosLecciones.js';
import { buildApp } from '../../src/app.js';
import { crearProveedorYoutube } from '../../src/providers/lecciones/youtubeProvider.js';
import { pool } from '../../src/shared/database.js';
import { migrar } from '../../src/shared/migraciones.js';
import { redis } from '../../src/shared/redis.js';
import { inyectarConLegal } from '../legalFixtures.js';

const roles = { admin: 'admin', docente: 'instructor', otro: 'instructor', inscrito: 'agremiado', pendiente: 'agremiado', externo: 'agremiado' };
type Cuenta = keyof typeof roles;
const ids = {} as Record<Cuenta, string>;
let app: Awaited<ReturnType<typeof buildApp>>;
let curso: string;
let verificaciones = 0;
const youtube = 'https://youtu.be/aqz-KE-bpKQ';
const drive = 'https://drive.google.com/file/d/video66/view?usp=sharing';
const consultar = crearProveedorYoutube('prueba', async url => {
  verificaciones++;
  const id = new URL(String(url)).searchParams.get('id');
  if (id === 'errorRed123') throw new Error('sin conexión');
  return Response.json({ items: id === 'aqz-KE-bpKQ' ? [{
    id, contentDetails: { duration: 'PT1H2M3S' }, snippet: { liveBroadcastContent: 'none' },
    status: { privacyStatus: 'public', embeddable: true, uploadStatus: 'processed' },
  }] : [] });
});

before(async () => {
  assert.equal(process.env.NODE_ENV, 'test');
  await migrar(pool);
  app = await buildApp({ consultarYoutube: consultar });
  for (const cuenta of Object.keys(roles) as Cuenta[]) {
    ids[cuenta] = (await pool.query(`insert into users(name,email,password_hash,role)
      values($1,$2,'prueba',$3) returning id`, [cuenta, randomUUID() + '@example.test', roles[cuenta]])).rows[0].id;
  }
  curso = (await pool.query(`insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,
    tipo_certificado,estado,"modalidadCobro") values($1,$2,$3,8,'HIBRIDA',0,30,'PARTICIPACION','PUBLICADO','GRATUITO') returning id`,
  [ids.admin, ids.docente, 'HU66 ' + randomUUID()])).rows[0].id;
  await pool.query(`insert into inscripciones_curso(curso_id,usuario_id,estado)
    values ($1,$2,'EN_CURSO'),($1,$3,'PENDIENTE_PAGO')`, [curso, ids.inscrito, ids.pendiente]);
});

after(async () => {
  try {
    await pool.query('delete from classes where curso_id=$1', [curso]);
    await pool.query('delete from cursos where id=$1', [curso]);
    await pool.query('delete from users where id=any($1::bigint[])', [Object.values(ids)]);
  } finally {
    await app?.close();
    await pool.end();
    redis.disconnect();
  }
});

async function clase(tema: string, dias: number, modalidad: string) {
  return (await pool.query(`insert into classes(curso_id,instructor_id,nombre,fecha,hora_inicio,hora_fin,lugar,modalidad)
    values($1,$2,$3,(now() at time zone 'America/Lima')::date+$4::int,'08:00','09:00','Aula',$5) returning id`,
  [curso, ids.docente, tema, dias, modalidad])).rows[0].id as string;
}

const lista = () => `/api/cursos/${curso}/grabaciones`;
const ruta = (id: string) => `/api/cursos/${curso}/sesiones/${id}/grabacion`;
async function pedir(cuenta: Cuenta, method: 'GET' | 'PUT' | 'DELETE', url: string, status: number, enlace?: string) {
  const respuesta = await inyectarConLegal(app, { method, url, headers: { authorization: 'Bearer ' + app.jwt.sign({ sub: ids[cuenta] }) },
    ...(enlace && { payload: { url: enlace } }) });
  assert.equal(respuesta.statusCode, status, respuesta.body);
  return respuesta;
}

test('HU-66 · rechaza accesos ajenos, reservas, sesiones futuras y enlaces inválidos antes de consultar YouTube', async () => {
  const futura = await clase('Futura', 5, 'AMBAS');
  const pasada = await clase('Tema', -3, 'PRESENCIAL');
  for (const cuenta of ['otro', 'pendiente', 'externo'] as const) await pedir(cuenta, 'GET', lista(), 403);
  for (const cuenta of ['otro', 'inscrito'] as const) await pedir(cuenta, 'PUT', ruta(pasada), 403, youtube);
  await pedir('admin', 'PUT', ruta(futura), 409, youtube);
  await pedir('admin', 'PUT', ruta('99999999999'), 404, youtube);
  for (const url of ['http://youtu.be/aqz-KE-bpKQ', 'https://drive.google.com/', 'https://drive.google.com/drive/folders/abc',
    'https://drive.google.com.ejemplo.pe/file/d/1/view', 'https://yo@drive.google.com/file/d/a/view',
    'https://youtube.com/watch?v=aqz-KE-bpKQ&v=aqz-KE-bpKQ', 'https://youtu.be/corto', 'javascript:alert(1)']) {
    assert.equal((await pedir('docente', 'PUT', ruta(pasada), 422, url)).json().code, 'ENLACE_NO_VALIDO');
  }
  assert.equal(verificaciones, 0);
  assert.equal((await consultar(['aqz-KE-bpKQ'])).size, 0, 'HU-37 mantiene la exigencia de videos no listados');
  const filas = (await pedir('inscrito', 'GET', lista(), 200)).json().grabaciones;
  assert.equal(filas[0].sesion, 'Sesión 1 · Tema');
  assert.equal(filas[0].url, null);
  assert.equal(filas[1].sesionId, futura);
  assert.equal((await pedir('docente', 'GET', lista(), 200)).json().grabaciones[1].puedeGestionar, false);
});

test('HU-66 · publicación concurrente, duración y aviso único, reemplazo y retiro auditados sin marcar asistencia', async () => {
  const id = await clase('Taller', -2, 'VIRTUAL');
  await pool.query('insert into enrollments(class_id,user_id) values($1,$2)', [id, ids.inscrito]);
  const publicar = () => pedir('docente', 'PUT', ruta(id), 200, youtube);
  const [respuesta] = await Promise.all([publicar(), publicar()]);
  assert.equal(respuesta.json().duracionMinutos, 63);
  const avisos = (await pedir('inscrito', 'GET', '/api/notificaciones', 200)).json().items;
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].tipo, 'grabacion');
  assert.equal(avisos[0].claseId, id);
  assert.equal(avisos[0].cursoId, curso);
  assert.equal((await pedir('pendiente', 'GET', '/api/notificaciones', 200)).json().noLeidas, 0);
  await pedir('docente', 'PUT', ruta(id), 422, 'https://youtu.be/noExiste123');
  await pedir('docente', 'PUT', ruta(id), 503, 'https://youtu.be/errorRed123');
  const detalle = await pedir('inscrito', 'GET', lista(), 200);
  assert.equal(detalle.headers['cache-control'], 'private, no-store');
  assert.match(detalle.body, /aqz-KE-bpKQ/);
  assert.equal((await pool.query('select 1 from attendances where class_id=$1', [id])).rowCount, 0);
  await pool.query(`update "grabacionesSesion" set "verificadoEn"=now()-interval '31 days' where "sesionId"=$1`, [id]);
  assert.doesNotMatch((await pedir('inscrito', 'GET', lista(), 200)).body, /aqz-KE-bpKQ/);
  await procesarLeccionesYoutube(consultar);
  assert.match((await pedir('inscrito', 'GET', lista(), 200)).body, /aqz-KE-bpKQ/);
  await pedir('admin', 'PUT', ruta(id), 200, drive);
  assert.ok((await pedir('inscrito', 'GET', lista(), 200)).body.includes(drive));
  await pedir('otro', 'DELETE', ruta(id), 403);
  await pedir('docente', 'DELETE', ruta(id), 204);
  assert.ok(!(await pedir('inscrito', 'GET', lista(), 200)).body.includes(drive));
  const cambios = await pool.query('select accion,"autorId" from "cambiosGrabacion" where "sesionId"=$1 order by id', [id]);
  assert.deepEqual(cambios.rows.map(c => [c.accion, c.autorId]), [['PUBLICAR', ids.docente], ['REEMPLAZAR', ids.admin], ['QUITAR', ids.docente]]);
  assert.equal((await pedir('inscrito', 'GET', '/api/notificaciones', 200)).json().noLeidas, 1);
});

test('HU-66 · una asignación por sesión no concede control de otras sesiones y se omiten las canceladas', async () => {
  const propia = await clase('Asignada', -4, 'PRESENCIAL');
  const ajena = await clase('Otra', -6, 'VIRTUAL');
  await pool.query('update classes set instructor_id=$1 where id=$2', [ids.otro, propia]);
  const asignadas = (await pedir('otro', 'GET', '/api/instructor/clases', 200)).json();
  assert.equal(asignadas.length, 1);
  assert.equal(asignadas[0].cursoId, curso);
  await pedir('otro', 'PUT', ruta(propia), 200, drive);
  await pedir('docente', 'PUT', ruta(propia), 403, drive);
  await pedir('otro', 'PUT', ruta(ajena), 403, drive);
  const visibles = (await pedir('otro', 'GET', lista(), 200)).json().grabaciones;
  assert.equal(visibles.length, 1);
  assert.equal(visibles[0].sesionId, propia);
  await pool.query(`update classes set estado='CANCELADA',"motivoCancelacion"='Prueba' where id=$1`, [propia]);
  await pedir('admin', 'PUT', ruta(propia), 404, drive);
  assert.ok(!(await pedir('inscrito', 'GET', lista(), 200)).body.includes(drive));
});

test('HU-66 · el plazo corre desde el cierre real y el vencimiento oculta enlaces y bloquea cambios', async () => {
  const id = await clase('Cierre', -1, 'AMBAS');
  await pedir('admin', 'PUT', ruta(id), 200, drive);
  await pool.query(`update cursos set estado='CERRADO',"cerradoEn"=now()-interval '2 months' where id=$1`, [curso]);
  assert.ok((await pedir('inscrito', 'GET', lista(), 200)).body.includes(drive));
  await pool.query(`update cursos set "cerradoEn"='2024-11-30 13:00:00-05' where id=$1`, [curso]);
  const vencida = (await pedir('inscrito', 'GET', lista(), 200)).json();
  assert.equal(vencida.disponibles, false);
  assert.equal(vencida.disponiblesHasta, '2025-02-28');
  assert.deepEqual(vencida.grabaciones, []);
  await pedir('admin', 'PUT', ruta(id), 409, drive);
});
