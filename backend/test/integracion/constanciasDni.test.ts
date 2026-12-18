import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { pool } from '../../src/shared/database.js';
import { migrar } from '../../src/shared/migraciones.js';
import { redis } from '../../src/shared/redis.js';

let app: FastifyInstance;
const marca = randomUUID();
const datos = { dni: '00006101', primerApellido: '  HUAMAN  ' };
const direccion = () => `2001:db8::${randomBytes(2).toString('hex')}:${randomBytes(2).toString('hex')}`;
const consultar = (payload: object, remoteAddress = direccion()) => app.inject({
  method: 'POST', url: '/api/publico/constancias/consulta', payload, remoteAddress
});

before(async () => {
  assert.equal(env.NODE_ENV, 'test');
  await migrar(pool);
  app = await buildApp();
  const { rows } = await pool.query<{ id: string }>(`insert into users(name,apellidos,dni,email,password_hash,role) values
    ('Instructor',null,null,$1,'prueba','instructor'),
    ('Ana María Huamán Flores','Huamán Flores','00006101',$2,'prueba','agremiado'),
    ('José De la Cruz Vargas','De la Cruz Vargas','00006102',$3,'prueba','agremiado'),
    ('Ana Torres','Torres','00006103',$4,'prueba','agremiado')
    returning id::text`, ['docente', 'ana', 'jose', 'otra'].map(alias => `${alias}@${marca}.test`));
  const docente = rows[0]!.id;
  const ana = rows[1]!.id;
  const jose = rows[2]!.id;
  const cursos = (await pool.query<{ id: string }>(`insert into cursos
    (creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,tipo_certificado,estado)
    values ($1,$1,'Curso actual',30,'PRESENCIAL',0,5,'PARTICIPACION','CERRADO'),
           ($1,$1,'Historia',12,'PRESENCIAL',0,5,'APROBACION','CERRADO') returning id::text`, [docente])).rows;
  const curso = cursos[0]!.id;
  const otro = cursos[1]!.id;
  await pool.query(`insert into inscripciones_curso(curso_id,usuario_id,estado,terminado_en)
    values ($1,$2,'TERMINADO',now()),($3,$2,'TERMINADO',now()),($1,$4,'TERMINADO',now())`, [curso, ana, otro, jose]);
  await pool.query(`insert into certificados_curso
    (curso_id,usuario_id,codigo,tipo,emitido_en,archivo,datos,estado,"reemplazadoPor") values
    ($1,$2,'HU61-A','PARTICIPACION','2026-04-03T12:00Z','%PDF-A',$5,'VALIDO',null),
    ($1,$2,'HU61-B','PARTICIPACION','2026-04-02T12:00Z','%PDF-B',null,'REEMPLAZADO','HU61-A'),
    ($3,$2,'HU61-C','APROBACION','2026-04-01T12:00Z','%PDF-C',null,'ANULADO',null),
    ($1,$4,'HU61-D','PARTICIPACION','2026-04-01T12:00Z','%PDF-D',null,'VALIDO',null)`,
  [curso, ana, otro, jose, { nombre: 'Ana María Huamán Flores', curso: 'Curso emitido', horasLectivas: 24,
    tipo: 'PARTICIPACION', demo: true, autorizacionDecano: { referencia: 'privada' } }]);
});

after(async () => {
  try {
    await pool.query('delete from cursos where creador_id=(select id from users where email=$1)', [`docente@${marca}.test`]);
    await pool.query('delete from users where email like $1', [`%@${marca}.test`]);
  } finally {
    await app?.close();
    await pool.end();
    redis.disconnect();
  }
});

test('HU-61: lista pública mínima, ordenada por emisión y coherente con la verificación por código', async () => {
  const respuesta = await consultar(datos);
  assert.equal(respuesta.statusCode, 200);
  assert.match(String(respuesta.headers['cache-control']), /no-store/);
  const listado = respuesta.json();
  assert.deepEqual(listado, {
    nombre: 'Ana María Huamán Flores', dniEnmascarado: '****6101',
    constancias: [
      { codigo: 'HU61-A', curso: 'Curso emitido', horasLectivas: 24, emitidoEn: '2026-04-03T12:00:00Z', estado: 'VALIDO' },
      { codigo: 'HU61-B', curso: 'Curso actual', horasLectivas: 30, emitidoEn: '2026-04-02T12:00:00Z', estado: 'REEMPLAZADO' },
      { codigo: 'HU61-C', curso: 'Historia', horasLectivas: 12, emitidoEn: '2026-04-01T12:00:00Z', estado: 'ANULADO' }
    ]
  });
  for (const item of listado.constancias) {
    const detalle = await app.inject({ url: '/api/certificados/' + item.codigo });
    assert.equal(detalle.statusCode, 200);
    const { codigo, curso, horasLectivas, emitidoEn, estado } = detalle.json();
    assert.deepEqual(item, { codigo, curso, horasLectivas, emitidoEn, estado });
    assert.equal(detalle.json().dniEnmascarado, undefined);
  }
});

test('HU-61: exige el primer apellido completo y no distingue DNI desconocido, datos erróneos o cuenta sin emisiones', async () => {
  const apellido = await consultar({ dni: '00006102', primerApellido: 'de  la CRUZ' });
  assert.equal(apellido.statusCode, 200);
  assert.equal(apellido.json().constancias.length, 1);
  for (const entrada of [
    { ...datos, dni: '00006199' }, { ...datos, primerApellido: 'Flores' }, { ...datos, primerApellido: 'Hua' },
    { dni: '00006102', primerApellido: 'De' }, { dni: '00006103', primerApellido: 'Torres' }
  ]) {
    const rechazo = await consultar(entrada);
    assert.equal(rechazo.statusCode, 404);
    assert.deepEqual(rechazo.json(), { code: 'CONSTANCIAS_NO_ENCONTRADAS', message: 'No encontramos constancias con esos datos.' });
    assert.match(String(rechazo.headers['cache-control']), /no-store/);
  }
});

test('HU-61: valida DNI de ocho dígitos, apellido y campos adicionales', async () => {
  const invalida = await consultar({ dni: '1234567x', primerApellido: '   ' });
  assert.equal(invalida.statusCode, 422);
  assert.deepEqual(Object.keys(invalida.json().fields).sort(), ['dni', 'primerApellido']);
  assert.equal((await consultar({ ...datos, primerApellido: 'a'.repeat(61) })).statusCode, 422);
  assert.equal((await consultar({ ...datos, extra: true })).statusCode, 422);
});

test('HU-61: limita por IP incluso los aciertos simultáneos y mantiene disponible el verificador por código', async () => {
  const ip = direccion();
  const respuestas = await Promise.all(Array.from({ length: 6 }, () => consultar(datos, ip)));
  assert.deepEqual(respuestas.map(r => r.statusCode).sort(), [200, 200, 200, 200, 200, 429]);
  const rechazo = await consultar({ ...datos, primerApellido: 'otro' }, ip);
  assert.equal(rechazo.statusCode, 429);
  assert.equal(rechazo.json().code, 'DEMASIADAS_CONSULTAS');
  const espera = Number(rechazo.headers['retry-after']);
  assert.ok(espera >= 1 && espera <= 60);
  assert.equal((await consultar(datos)).statusCode, 200);
  assert.equal((await app.inject({ url: '/api/certificados/HU61-A', remoteAddress: ip })).statusCode, 200);
  const huella = createHash('sha256').update(ip).digest('hex');
  const clave = `gestioncapa:${env.DB_NAME}:acceso:cuenta:constancias:${huella}`;
  assert.ok(await redis.pttl(clave) > 0);
  await redis.pexpire(clave, 0);
  assert.equal((await consultar(datos, ip)).statusCode, 200);
});
