<<<<<<< HEAD
import { inyectarConLegal } from "../legalFixtures.js";
=======
import { prepararPadron } from './padronPrueba.js';
>>>>>>> main
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { pool } from '../../src/shared/database.js';
import { redis } from '../../src/shared/redis.js';
import { migrar } from '../../src/shared/migraciones.js';
import { reloj } from '../../src/services/qr/qrToken.js';

let app: FastifyInstance;
const org = String(Date.now());
const ajena = String(Number(org) + 1);
const usuarios = new Map<string, { id: string; token: string }>();
<<<<<<< HEAD
const llamar = (usuario: string | null, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => inyectarConLegal(app, { method, url,
=======
const llamar = (usuario: string | null, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => app.inject({ method, url,
>>>>>>> main
  headers: usuario ? { authorization: `Bearer ${usuarios.get(usuario)!.token}` } : {}, ...(payload ? { payload } : {}) });
async function curso(modalidad = 'PRESENCIAL') {
  const respuesta = await llamar('admin', 'POST', '/api/cursos', { titulo: 'Sesiones HU-13', instructorId: usuarios.get('docente')!.id,
    horasLectivas: 10, modalidad, costo: 0, cupos: 20, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Práctica' }] });
  assert.equal(respuesta.statusCode, 201, respuesta.body);
  return respuesta.json();
}
const sesion = (cambios = {}) => ({ nombre: 'Práctica presencial', fecha: '2033-06-10', horaInicio: '10:00', horaFin: '11:00', lugar: 'Auditorio CPPP', ...cambios });
test('HU-31: la campana es personal, paginada y conserva la primera lectura', async () => {
  const ruta = '/api/notificaciones';
  const listar = (actor: string, parametros = '') => llamar(actor, 'GET', ruta + parametros);
  assert.equal((await llamar(null, 'GET', ruta)).statusCode, 401);
  for (const actor of ['colegiado', 'admin', 'docente']) {
    const vacia = await listar(actor);
    assert.equal(vacia.statusCode, 200, vacia.body);
    assert.deepEqual(vacia.json(), { items: [], noLeidas: 0, siguiente: null });
  }
  const c = await curso();
  await llamar('admin', 'POST', '/api/cursos/' + c.id + '/publicar');
  const inscribir = () => llamar('colegiado', 'POST', '/api/cursos/' + c.id + '/inscribirme');
  assert.equal((await inscribir()).statusCode, 201);
  assert.equal((await inscribir()).statusCode, 200);
  const alta = await llamar('admin', 'POST', '/api/cursos/' + c.id + '/sesiones', sesion({ fecha: '2034-08-02' }));
  assert.equal(alta.statusCode, 201, alta.body);
  const claseId = alta.json().id;
  await llamar('admin', 'POST', '/api/clases/' + claseId + '/cancelar', { motivo: 'Cierre de sede' });
  const primera = await listar('colegiado', '?limite=1');
  assert.equal(primera.headers['cache-control'], 'private, no-store');
  const { items: [aviso], noLeidas, siguiente } = primera.json();
  assert.equal(noLeidas, 2);
  assert.equal(siguiente, aviso.id);
  assert.equal(aviso.tipo, 'sesionCancelada');
  assert.equal(aviso.claseId, claseId);
  assert.equal(aviso.leidoEn, null);
  assert.deepEqual(Object.keys(aviso).sort(), ['id','tipo','nombre','cursoId','claseId','creadoEn','leidoEn'].sort());
  const segunda = (await listar('colegiado', '?antesDe=' + siguiente)).json();
  assert.equal(segunda.noLeidas, 2);
  assert.equal(segunda.siguiente, null);
  assert.equal(segunda.items[0].tipo, 'inscripcion');
  assert.equal(segunda.items[0].cursoId, c.id);
  assert.equal((await listar('colegiadoAjeno')).json().noLeidas, 0);
  assert.equal((await listar('colegiado', '?usuarioId=1')).statusCode, 422);
  assert.equal((await listar('colegiado', '?antesDe=0')).statusCode, 422);
  const leer = (actor: string | null) => llamar(actor, 'PUT', ruta + '/' + aviso.id + '/lectura');
  assert.equal((await leer(null)).statusCode, 401);
  for (const actor of ['colegiadoAjeno', 'admin', 'docente']) assert.equal((await leer(actor)).statusCode, 404);
  const lecturas = await Promise.all([leer('colegiado'), leer('colegiado')]);
  assert.equal(lecturas[0].statusCode, 200);
  assert.ok(lecturas[0].json().leidoEn);
  assert.deepEqual(lecturas[0].json(), lecturas[1].json());
  const final = (await listar('colegiado')).json();
  assert.equal(final.items[0].leidoEn, lecturas[0].json().leidoEn);
  assert.equal(final.noLeidas, 1);
  assert.equal(final.items[1].leidoEn, null);
});

test('HU29: un cambio real y la cancelación avisan una vez al inscrito del curso', async () => {
  const c = await curso();
  assert.equal((await llamar('admin', 'POST', `/api/cursos/${c.id}/publicar`)).statusCode, 200);
  assert.equal((await llamar('colegiado', 'POST', `/api/cursos/${c.id}/inscribirme`)).statusCode, 201);
  const datos = sesion({ fecha: '2034-06-10', modalidad: 'PRESENCIAL' });
  const alta = await llamar('admin', 'POST', `/api/cursos/${c.id}/sesiones`, datos);
  assert.equal(alta.statusCode, 201, alta.body);
  const ruta = `/api/clases/${alta.json().id}`;
  const cambios = { ...datos, instructorId: usuarios.get('docente')!.id, lugar: 'Sala 2' };
  const ediciones = await Promise.all([llamar('admin', 'PUT', ruta, cambios), llamar('admin', 'PUT', ruta, cambios)]);
  assert.deepEqual(ediciones.map(respuesta => respuesta.statusCode), [200, 200], ediciones[0]!.body);
  assert.equal((await llamar('admin', 'POST', ruta + '/cancelar', { motivo: 'Cambio de sede' })).statusCode, 200);
  assert.equal((await llamar('admin', 'POST', ruta + '/cancelar')).statusCode, 409);
  const { rows } = await pool.query(`select "usuarioId"::text,datos->'detalles' as detalles from "notificacionesCorreo"
    where "cursoId"=$1 and tipo='CAMBIO_SESION' order by "creadoEn"`, [c.id]);
  assert.deepEqual(rows.map(fila => fila.usuarioId), [usuarios.get('colegiado')!.id, usuarios.get('colegiado')!.id]);
  assert.match(rows[0]!.detalles.join(' '), /Auditorio CPPP.*Sala 2/);
  assert.match(rows[1]!.detalles.join(' '), /canceló/);
});
let retirarPadron: (() => Promise<void>) | undefined;
before(async () => {
  await migrar(pool); app = await buildApp();

  for (const [nombre, rol, organizacion] of [['admin', 'admin', org], ['docente', 'instructor', org], ['otroDocente', 'instructor', org],
    ['colegiado', 'agremiado', org], ['adminMigrado', 'admin', org], ['adminAjeno', 'admin', ajena], ['colegiadoAjeno', 'agremiado', ajena]]) {
    const persona = (await pool.query<{ id: string }>("insert into users(name,email,password_hash,role) values($1,$2,'sin-acceso',$3) returning id::text",
      [nombre, `sesiones-${org}-${nombre!.toLowerCase()}@prueba.local`, rol])).rows[0]!;
    usuarios.set(nombre!, { id: persona.id, token: app.jwt.sign({ sub: persona.id }) });
  }
  retirarPadron = await prepararPadron([...usuarios.values()].map(persona => persona.id));
});
after(async () => {
  await retirarPadron?.();
  const ids = [...usuarios.values()].map(persona => persona.id);
  const salas = 'select identificador from reuniones where "creadorIdentificador"=any($1::bigint[])';
  await pool.query(`delete from "notificacionesReunion" where "reunionIdentificador" in (${salas})`, [ids]);
  await pool.query(`delete from "participantesReunion" where "reunionIdentificador" in (${salas})`, [ids]);
  await pool.query('delete from reuniones where "creadorIdentificador"=any($1::bigint[])', [ids]);
  await pool.query('delete from classes where instructor_id=any($1::bigint[])', [[...usuarios.values()].map(p => p.id)]);
  await pool.query('delete from cursos where creador_id=any($1::bigint[])', [[...usuarios.values()].map(p => p.id)]);
  await pool.query('delete from users where id=any($1::bigint[])', [[...usuarios.values()].map(p => p.id)]);

  await app?.close(); await pool.end(); redis.disconnect();
});
test('HU-13: admin programa sesiones asociadas al curso y se consultan en orden', async () => {
  const c = await curso();
  for (const fecha of ['2033-06-12', '2033-06-11']) {
    const respuesta = await llamar('admin', 'POST', `/api/cursos/${c.id}/sesiones`, sesion({ fecha }));
    assert.equal(respuesta.statusCode, 201, respuesta.body);
    assert.equal(respuesta.json().cursoId, c.id);
    assert.equal(respuesta.json().instructor.id, usuarios.get('docente')!.id);
    const fila = (await pool.query('select curso_id::text from classes where id=$1', [respuesta.json().id])).rows[0];
    assert.equal(fila.curso_id, c.id);
  }
  const detalle = (await llamar('docente', 'GET', `/api/cursos/${c.id}`)).json();
  assert.deepEqual(detalle.sesiones.map((s: { fecha: string }) => s.fecha), ['2033-06-11', '2033-06-12']);
  assert.equal(detalle.sesiones[0].lugar, 'Auditorio CPPP');
  assert.equal(detalle.sesiones[0].horaInicio, '10:00');
  assert.equal(detalle.sesiones[0].horaFin, '11:00');
});
test('HU-13: permisos, modalidad, fechas y horarios se validan sin guardar sesiones', async () => {
  const c = await curso(); const ruta = `/api/cursos/${c.id}/sesiones`;
  assert.equal((await llamar(null, 'POST', ruta, sesion())).statusCode, 401);
  for (const usuario of ['docente', 'otroDocente', 'colegiado']) {
    assert.equal((await llamar(usuario, 'POST', ruta, sesion())).statusCode, 403);
  }
  for (const cambio of [{ fecha: '2033-02-30' }, { fecha: '' }, { horaInicio: '25:00' }, { horaFin: '09:00' }, { horaFin: '10:00' }, { lugar: ' ' }, { nombre: '' }]) {
    assert.equal((await llamar('admin', 'POST', ruta, sesion(cambio))).statusCode, 422);
  }
  // HU-26: un curso virtual programa sesiones para dictarlas en el aula virtual.
  const virtual = await curso('VIRTUAL');
  const sesionVirtual = await llamar('admin', 'POST', `/api/cursos/${virtual.id}/sesiones`, sesion({ fecha: '2033-02-14', lugar: 'Aula virtual' }));
  assert.equal(sesionVirtual.statusCode, 201, sesionVirtual.body);
  assert.equal((await llamar('admin', 'POST', '/api/cursos/abc/sesiones', sesion())).statusCode, 404);
  assert.equal((await pool.query('select count(*) from classes where curso_id=$1', [c.id])).rows[0].count, '0');
});
test('HU-13: dos cursos no pueden programar simultáneamente al mismo instructor', async () => {
  const a = await curso(); const b = await curso('HIBRIDA');
  const respuestas = await Promise.all([a, b].map(c => llamar('admin', 'POST', `/api/cursos/${c.id}/sesiones`, sesion({ fecha: '2033-06-13' }))));
  assert.deepEqual(respuestas.map(r => r.statusCode).sort(), [201, 409]);
  const contigua = await llamar('admin', 'POST', `/api/cursos/${a.id}/sesiones`, sesion({ fecha: '2033-06-13', horaInicio: '11:00', horaFin: '12:00' }));
  assert.equal(contigua.statusCode, 201, contigua.body);
});
test('HU-13/HU-20: QR alimenta el 80 %, excluye otros cursos y sesiones canceladas', async () => {
  const ahoraOriginal = reloj.ahora;
  reloj.ahora = () => Date.UTC(2033, 6, 10, 15, 0, 1);

  try {
  const c = await curso(); const ruta = `/api/cursos/${c.id}`;
  assert.equal((await llamar('admin', 'POST', `${ruta}/publicar`)).statusCode, 200);
  assert.equal((await llamar('colegiado','POST',`${ruta}/inscribirme`)).statusCode,201);
  const vacia = await llamar('colegiado', 'GET', `${ruta}/mi-asistencia`);
  assert.equal(vacia.statusCode, 200, vacia.body);
  assert.deepEqual(vacia.json(), { totalSesiones: 0, presentes: 0, porcentaje: 0, requisitoAsistencia: 80, cumpleAsistencia: false });
  const sesiones: string[] = [];
  for (let i = 0; i < 5; i++) {
    const nueva = await llamar('admin', 'POST', `${ruta}/sesiones`, sesion({ fecha: `2033-07-${10 + i}` }));
    assert.equal(nueva.statusCode, 201, nueva.body); sesiones.push(nueva.json().id);
    assert.equal((await pool.query('select 1 from enrollments where class_id=$1 and user_id=$2',[nueva.json().id,usuarios.get('colegiado')!.id])).rowCount,1,'La sesión nueva incorpora inscripciones confirmadas del curso');
    if (i < 4) {
      const qr = await llamar('docente', 'GET', `/api/clases/${nueva.json().id}/qr`);
      const marcada = await llamar('colegiado', 'POST', '/api/asistencia/marcar', { token: qr.json().token });
      assert.equal(marcada.statusCode, 201, marcada.body);
    }
  }
  assert.deepEqual((await llamar('colegiado', 'GET', `${ruta}/mi-asistencia`)).json(),
    { totalSesiones: 5, presentes: 4, porcentaje: 80, requisitoAsistencia: 80, cumpleAsistencia: true });
  await pool.query("update classes set estado='CANCELADA' where id=$1", [sesiones[0]]);
  assert.deepEqual((await llamar('colegiado', 'GET', `${ruta}/mi-asistencia`)).json(),
    { totalSesiones: 4, presentes: 3, porcentaje: 75, requisitoAsistencia: 80, cumpleAsistencia: false });
  const otro = await curso();
  assert.equal((await llamar('admin', 'POST', `/api/cursos/${otro.id}/publicar`)).statusCode, 200);
  assert.equal((await llamar('colegiado', 'GET', `/api/cursos/${otro.id}/mi-asistencia`)).json().totalSesiones, 0);
  assert.equal((await llamar('colegiadoAjeno', 'GET', `${ruta}/mi-asistencia`)).statusCode, 200);
  assert.equal((await llamar('docente', 'GET', `${ruta}/mi-asistencia`)).statusCode, 403);
  const borrador = await curso();
  assert.equal((await llamar('colegiado', 'GET', `/api/cursos/${borrador.id}/mi-asistencia`)).statusCode, 403);
  } finally {
    reloj.ahora = ahoraOriginal;
  }
});

test('HU-13: las rutas de clases tampoco permiten acceso a sesiones de otro instructor', async () => {
  const c = await curso();
  const creada = await llamar('admin', 'POST', `/api/cursos/${c.id}/sesiones`, sesion({ fecha: '2033-08-10' }));
  assert.equal(creada.statusCode, 201, creada.body);
  const id = creada.json().id;
  for (const sufijo of ['', '/inscritos', '/asistencia', '/qr']) {
    assert.equal((await llamar('otroDocente', 'GET', `/api/clases/${id}${sufijo}`)).statusCode, 403);
    assert.equal((await llamar('otroDocente', 'GET', `/api/clases/0${id}${sufijo}`)).statusCode, 403);
  }
  assert.equal((await llamar('otroDocente', 'POST', `/api/clases/${id}/cancelar`)).statusCode, 403);
  assert.equal((await inyectarConLegal(app, { method: 'HEAD', url: `/api/clases/${id}`, headers: { authorization: `Bearer ${usuarios.get('otroDocente')!.token}` } })).statusCode, 403);
  assert.equal((await llamar('otroDocente', 'GET', '/api/clases')).statusCode,403);
  const editar = (usuario: string, instructor: string) => inyectarConLegal(app, { method: 'PUT', url: `/api/clases/${id}`,
    headers: { authorization: `Bearer ${usuarios.get(usuario)!.token}` }, payload: { ...sesion({ fecha: '2033-08-10' }), instructorId: usuarios.get(instructor)!.id } });
  assert.equal((await editar('otroDocente', 'docente')).statusCode, 403);
  assert.equal((await editar('admin', 'otroDocente')).statusCode, 422);
  assert.equal((await editar('admin', 'docente')).statusCode, 200);

  const inscripcion = await llamar('admin', 'POST', `/api/clases/${id}/inscritos`, { email: `sesiones-${org}-colegiado@prueba.local` });
  assert.equal(inscripcion.statusCode, 403, inscripcion.body);
  const cursoId=(await pool.query('select curso_id::text from classes where id=$1',[id])).rows[0].curso_id;
  await llamar('admin','POST',`/api/cursos/${cursoId}/publicar`);
  await llamar('colegiado','POST',`/api/cursos/${cursoId}/inscribirme`);
  assert.equal((await llamar('admin','POST',`/api/clases/${id}/inscritos`,{email:`sesiones-${org}-colegiado@prueba.local`})).statusCode,409,'La inscripción de curso ya añade las sesiones');
  assert.equal((await pool.query('select user_id::text from enrollments where class_id=$1', [id])).rows[0].user_id, usuarios.get('colegiado')!.id);
});

test('HU-24: el instructor reprograma sin perder asistencia y cancela con aviso y bloqueo de ambos accesos', async () => {
  const c = await curso('HIBRIDA');
  const base = '/api/cursos/' + c.id;
  await llamar('admin', 'POST', base + '/publicar');
  assert.equal((await llamar('colegiado', 'POST', base + '/inscribirme')).statusCode, 201);
  const alta = await llamar('admin', 'POST', base + '/sesiones', sesion({ fecha: '2035-05-10', modalidad: 'AMBAS' }));
  assert.equal(alta.statusCode, 201, alta.body);
  const { id } = alta.json();
  const ruta = '/api/clases/' + id;
  const cambio = ruta + '/reprogramar';
  const horario = { fecha: '2035-05-11', horaInicio: '11:00', horaFin: '12:00' };
  const motivo = { motivo: '  Cierre del auditorio  ' };
  const alumno = usuarios.get('colegiado')!.id;
  await pool.query('insert into attendances(class_id,user_id,created_by) values($1,$2,$2)', [id, alumno]);
  for (const actor of ['colegiado', 'otroDocente']) {
    assert.equal((await llamar(actor, 'POST', cambio, horario)).statusCode, 403);
    assert.equal((await llamar(actor, 'POST', ruta + '/cancelar', motivo)).statusCode, 403);
  }
  for (const cuerpo of [{ motivo: ' ' }, { motivo: 'x'.repeat(501) }, {}]) {
    assert.equal((await llamar('docente', 'POST', ruta + '/cancelar', cuerpo)).statusCode, 422);
  }
  for (const cambioInvalido of [{ instructorId: '2' }, { horaFin: '10:00' }, { fecha: '2035-02-30' }]) {
    assert.equal((await llamar('docente', 'POST', cambio, { ...horario, ...cambioInvalido })).statusCode, 422);
  }
  assert.equal((await llamar('admin', 'POST', base + '/sesiones', sesion({ fecha: horario.fecha }))).statusCode, 201);
  assert.equal((await llamar('docente', 'POST', cambio, { ...horario, horaInicio: '10:59' })).statusCode, 409);
  const cambios = await Promise.all(['docente', 'admin'].map(actor => llamar(actor, 'POST', cambio, horario)));
  for (const respuesta of cambios) {
    assert.equal(respuesta.statusCode, 200, respuesta.body);
    assert.equal(respuesta.json().fecha, horario.fecha);
  }
  assert.equal((await pool.query('select 1 from attendances where class_id=$1 and user_id=$2', [id, alumno])).rowCount, 1);
  const pendiente = async () => (await llamar('colegiado', 'GET', '/api/inicio')).json().sesiones.items
    .some((s: { id: string }) => s.id === id);
  assert.equal(await pendiente(), true);
  const sala = (await pool.query(`select identificador, to_char("inicioProgramado" at time zone 'America/Lima','YYYY-MM-DD HH24:MI') as inicio
    from reuniones where "claseIdentificador"=$1`, [id])).rows[0];
  assert.equal(sala.inicio, '2035-05-11 11:00');
  const reunion = '/api/reuniones/' + sala.identificador;
  assert.equal((await llamar('docente', 'POST', reunion + '/iniciar')).statusCode, 200);
  const baja = await llamar('docente', 'POST', ruta + '/cancelar', motivo);
  assert.equal(baja.statusCode, 200, baja.body);
  assert.equal(baja.json().estado, 'CANCELADA');
  assert.equal(await pendiente(), false);
  const inscrito = (await llamar('colegiado', 'GET', '/api/participante/clases')).json().find((s: { id: string }) => s.id === id);
  assert.equal(inscrito.motivoCancelacion, motivo.motivo.trim());
  assert.equal((await pool.query(`select 1 from "notificacionesReunion" where "reunionIdentificador"=$1 and estado='pendiente'`, [sala.identificador])).rowCount, 0);
  assert.equal((await llamar('admin', 'GET', ruta)).json().motivoCancelacion, motivo.motivo.trim());
  assert.equal((await llamar('docente', 'GET', '/api/instructor/clases')).json().some((s: { id: string }) => s.id === id), false);
  for (const respuesta of [
    await llamar('docente', 'GET', ruta + '/qr'), await llamar('docente', 'POST', cambio, horario),
    await llamar('docente', 'POST', reunion + '/iniciar'), await llamar('colegiado', 'POST', reunion + '/credencial'),
  ]) {
    assert.equal(respuesta.statusCode, 409, respuesta.body);
    assert.match(respuesta.json().message, /cancelada/i);
  }
  const avisos = (await pool.query(`select "usuarioId"::text,datos->'detalles' as detalles from "notificacionesCorreo"
    where "cursoId"=$1 and tipo='CAMBIO_SESION' order by "creadoEn"`, [c.id])).rows;
  assert.deepEqual(avisos.map(fila => fila.usuarioId), [alumno, alumno]);
  assert.match(avisos[0].detalles.join(' '), /2035-05-10.*2035-05-11/);
  assert.match(avisos[1].detalles.join(' '), /Cierre del auditorio/);
  const campana = (await llamar('colegiado', 'GET', '/api/notificaciones')).json();
  assert.deepEqual(campana.items.filter((item: { claseId: string }) => item.claseId === id)
    .map((item: { tipo: string }) => item.tipo), ['sesionCancelada', 'sesionModificada']);
});

test('HU-25: foro privado por sesión, respuestas paginadas y moderación sin citas residuales', async () => {
  const base = '/api/cursos/' + (await curso()).id;
  assert.equal((await llamar('admin', 'POST', base + '/publicar')).statusCode, 200);
  async function programar(fecha: string) {
    const alta = await llamar('admin', 'POST', base + '/sesiones', sesion({ fecha }));
    assert.equal(alta.statusCode, 201, alta.body);
    return alta.json().id as string;
  }
  const id = await programar('2036-05-13');
  const ruta = '/api/sesiones/' + id + '/foro';
  const otra = '/api/sesiones/' + await programar('2036-05-14') + '/foro';
  const pregunta = { texto: '  ¿Cuál es el plazo?  ' };
  assert.equal((await llamar(null, 'GET', ruta)).statusCode, 401);
  for (const actor of ['colegiado', 'otroDocente']) {
    assert.equal((await llamar(actor, 'GET', ruta)).statusCode, 403);
    assert.equal((await llamar(actor, 'POST', ruta, pregunta)).statusCode, 403);
  }
  assert.equal((await llamar('admin', 'POST', ruta, pregunta)).statusCode, 403);
  assert.equal((await llamar('colegiado', 'POST', base + '/inscribirme')).statusCode, 201);
  for (const datos of [{ texto: ' ' }, { texto: 'x'.repeat(2001) }, { ...pregunta, autorId: '1' }, { texto: 'a\0b' }]) {
    assert.equal((await llamar('colegiado', 'POST', ruta, datos)).statusCode, 422);
  }
  const alta = await llamar('colegiado', 'POST', ruta, pregunta);
  assert.equal(alta.statusCode, 201, alta.body);
  const preguntaId = alta.json().id;
  const respuesta = { preguntaId, texto: 'Hasta el viernes.' };
  assert.equal((await llamar('docente', 'POST', otra, respuesta)).statusCode, 404);
  assert.deepEqual((await llamar('docente', 'GET', otra)).json().items, []);
  const contestacion = await llamar('docente', 'POST', ruta, respuesta);
  assert.equal(contestacion.statusCode, 201, contestacion.body);
  const respuestaId = contestacion.json().id;
  assert.equal((await llamar('colegiado', 'POST', ruta, { ...respuesta, preguntaId: respuestaId })).statusCode, 404);
  const primera = await llamar('colegiado', 'GET', ruta + '?limite=1');
  assert.equal(primera.headers['cache-control'], 'private, no-store');
  const { items: [mensaje], siguiente } = primera.json();
  assert.equal(siguiente, respuestaId);
  assert.equal(mensaje.autor, 'docente');
  assert.equal(mensaje.preguntaId, preguntaId);
  assert.equal(mensaje.pregunta, pregunta.texto.trim());
  assert.equal(mensaje.texto, respuesta.texto);
  const pagina = (await llamar('docente', 'GET', ruta + '?antesDe=' + siguiente)).json();
  assert.equal(pagina.siguiente, null);
  const inicial = pagina.items[0];
  assert.ok(Number.isFinite(Date.parse(inicial.creadoEn)));
  assert.deepEqual(inicial, { id: preguntaId, sesionId: id, autor: 'colegiado', creadoEn: inicial.creadoEn,
    texto: pregunta.texto.trim(), preguntaId: null, pregunta: null });
  for (const actor of ['colegiado', 'docente']) {
    assert.equal((await llamar(actor, 'DELETE', ruta + '/' + preguntaId)).statusCode, 403);
  }
  assert.equal((await llamar('admin', 'DELETE', otra + '/' + preguntaId)).statusCode, 404);
  assert.equal((await llamar('admin', 'DELETE', ruta + '/' + preguntaId)).statusCode, 204);
  assert.equal((await llamar('colegiado', 'POST', ruta, respuesta)).statusCode, 404);
  const visible = (await llamar('colegiado', 'GET', ruta)).json();
  assert.deepEqual(visible.items, [{ ...mensaje, pregunta: null }]);
  assert.equal((await llamar('admin', 'DELETE', ruta + '/' + respuestaId)).statusCode, 204);
  assert.deepEqual((await llamar('docente', 'GET', ruta)).json().items, []);
  assert.equal((await llamar('admin', 'POST', '/api/clases/' + id + '/cancelar', { motivo: 'Cierre' })).statusCode, 200);
  assert.equal((await llamar('colegiado', 'POST', ruta, pregunta)).statusCode, 409);
});

test('HU-25: el foro vuelve a comprobar el acceso y respeta el cierre del curso', async () => {
  const { id } = await curso();
  const base = '/api/cursos/' + id;
  await llamar('admin', 'POST', base + '/publicar');
  await llamar('colegiado', 'POST', base + '/inscribirme');
  const alta = await llamar('admin', 'POST', base + '/sesiones', sesion({ fecha: '2036-05-15' }));
  const ruta = '/api/sesiones/' + alta.json().id + '/foro';
  for (const consulta of ['?limite=51', '?antesDe=0', '?autorId=1']) {
    assert.equal((await llamar('colegiado', 'GET', ruta + consulta)).statusCode, 422);
  }
  const pregunta = await llamar('docente', 'POST', ruta, { texto: '¿Qué dudas quedan?' });
  assert.equal(pregunta.statusCode, 201);
  const respuesta = { preguntaId: pregunta.json().id, texto: '¿Hay material adicional?' };
  assert.equal((await llamar('colegiado', 'POST', ruta, respuesta)).statusCode, 201);
  await pool.query("update inscripciones_curso set estado='CANCELADA' where curso_id=$1", [id]);
  assert.equal((await llamar('colegiado', 'GET', ruta)).statusCode, 403);
  assert.equal((await llamar('colegiado', 'POST', ruta, respuesta)).statusCode, 403);
  await pool.query("update cursos set estado='CERRADO' where id=$1", [id]);
  const lectura = (await llamar('docente', 'GET', ruta)).json();
  assert.equal(lectura.puedePublicar, false);
  assert.equal(lectura.items.length, 2);
  assert.equal((await llamar('docente', 'POST', ruta, respuesta)).statusCode, 409);
  assert.equal((await llamar('admin', 'DELETE', ruta + '/' + respuesta.preguntaId)).statusCode, 204);
});
