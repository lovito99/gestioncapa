import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { pool } from '../../src/shared/database.js';
import { migrar } from '../../src/shared/migraciones.js';
import { redis } from '../../src/shared/redis.js';
import { inyectarConLegal } from '../legalFixtures.js';

let app: FastifyInstance;
const marca = randomUUID();
const perfil = '/api/perfil/academico';
const datos = { gradoAcademico: 'MAESTRIA', especialidad: ' Historia ', tieneTitulo: true, numeroTitulo: ' 001-P ' };
const persona = { dni: '00005901', nombres: 'Luz', apellidos: 'Prueba', email: `luz-${marca}@prueba.local`,
  celular: '987654321', password: 'abcdefgh', aceptaPrivacidad: true };
const registrar = (campos: object) => inyectarConLegal(app, { method: 'POST', url: '/api/auth/registro',
  remoteAddress: '198.51.100.59', payload: { ...persona, ...campos } });
const sesion = (id: string) => ({ authorization: `Bearer ${app.jwt.sign({ sub: id })}` });

before(async () => { await migrar(pool); app = await buildApp(); });
after(async () => {
  try {
    await pool.query('delete from classes where nombre=$1', [marca]);
    await pool.query('delete from cursos where titulo=$1', [marca]);
    await pool.query('delete from "auditoriaRegistro" where "usuarioId" in (select id from users where email=$1)', [persona.email]);
    await pool.query('delete from users where email like $1', [`%-${marca}@prueba.local`]);
  } finally { await app?.close(); await pool.end(); redis.disconnect(); }
});

test('HU-59: alta, edición del titular y consulta de formación con permisos y sin número de título', async () => {
  const invalido = await registrar({ ...datos, numeroTitulo: ' ' });
  assert.equal(invalido.statusCode, 422);
  assert.ok(invalido.json().fields.numeroTitulo);
  const alta = await registrar(datos);
  assert.equal(alta.statusCode, 201, alta.body);
  assert.ok(!alta.body.includes('001-P'));
  const { usuario, token } = alta.json();
  const headers = { authorization: `Bearer ${token}` };
  const leer = async () => (await app.inject({ url: '/api/perfil', headers })).json();
  const editar = (payload: object) => app.inject({ method: 'PATCH', url: perfil, payload, headers });
  assert.equal((await leer()).numeroTitulo, '001-P');
  const contacto = await app.inject({ method: 'PATCH', url: '/api/perfil', headers, payload: { celular: '987654322' } });
  assert.equal(contacto.json().especialidad, 'Historia');
  for (const payload of [{ especialidad: 'Otra' }, { ...datos, usuarioId: '1' }, { ...datos, tieneTitulo: false }]) {
    assert.equal((await editar(payload)).statusCode, 422);
  }
  const actores = await pool.query<{ id: string }>(`insert into users(name,email,role,password_hash)
    select rol, n || '-' || $1::text || '@prueba.local',rol,'prueba' from
    (values (1,'admin'),(2,'instructor'),(3,'instructor'),(4,'agremiado')) as a(n,rol) returning id::text`, [marca]);
  const [admin, instructor, otro, antiguo] = actores.rows.map(fila => fila.id) as [string, string, string, string];
  const curso = (await pool.query(`insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,tipo_certificado)
    values($1,$2,$3,20,'PRESENCIAL',0,10,'APROBACION') returning id::text`, [admin, instructor, marca])).rows[0].id;
  const ruta = `/api/cursos/${curso}/inscritos`;
  const consultar = (url: string, id = admin) => inyectarConLegal(app, { url, headers: sesion(id) });
  assert.equal((await app.inject({ url: ruta })).statusCode, 401);
  assert.equal((await consultar(ruta, usuario.id)).statusCode, 403);
  assert.equal((await consultar(ruta, otro)).statusCode, 403);
  assert.equal((await consultar('/api/cursos/999999999/inscritos')).statusCode, 404);
  assert.deepEqual((await consultar(ruta)).json().inscritos, []);
  assert.equal((await app.inject({ method: 'PATCH', url: perfil, payload: datos, headers: sesion(admin) })).statusCode, 403);
  await pool.query('insert into inscripciones_curso(curso_id,usuario_id) values($1,$2),($1,$3)', [curso, usuario.id, antiguo]);
  const clase = (await pool.query(`insert into classes(curso_id,instructor_id,nombre,fecha,hora_inicio,hora_fin,lugar,estado)
    values($1,$2,$3,'2099-03-01','09:30','11:00','Aula','PROGRAMADA') returning id`, [curso, instructor, marca])).rows[0].id;
  await pool.query('insert into enrollments(class_id,user_id) values($1,$2)', [clase, usuario.id]);
  const lista = await consultar(ruta);
  assert.deepEqual(lista.json().curso, { id: curso, titulo: marca });
  assert.deepEqual(lista.json().inscritos.find((p: { id: string }) => p.id === antiguo),
    { id: antiguo, nombre: 'agremiado', gradoAcademico: null, especialidad: null, pago: 'NO_REQUIERE' });
  for (const respuesta of [lista, await consultar(ruta, instructor), await consultar(`/api/clases/${clase}/inscritos`),
    await consultar(`/api/admin/reportes/cursos/${curso}`)]) {
    assert.equal(respuesta.statusCode, 200, respuesta.body);
    assert.match(respuesta.body, /"gradoAcademico":"MAESTRIA"/);
    assert.match(respuesta.body, /"especialidad":"Historia"/);
    assert.doesNotMatch(respuesta.body, /numeroTitulo|tieneTitulo|001-P/);
  }
  const cambio = await editar({ gradoAcademico: 'DOCTORADO', especialidad: 'Arte', tieneTitulo: false });
  assert.equal(cambio.statusCode, 200, cambio.body);
  assert.equal(cambio.json().celular, '987654322');
  assert.equal((await leer()).tieneTitulo, false);
  assert.ok(!(await leer()).numeroTitulo);
  assert.match((await consultar(ruta)).body, /"especialidad":"Arte"/);
});
