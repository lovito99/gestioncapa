import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { pool } from '../../src/shared/database.js';
import { migrar } from '../../src/shared/migraciones.js';
import { redis } from '../../src/shared/redis.js';
import { conTransaccion } from '../../src/shared/transaccion.js';

let app: FastifyInstance;
const marca = `hu57-${randomUUID().slice(0, 8)}`;
const datos = { dni: '00005711', nombres: 'Docente', apellidos: 'Prueba de consentimiento',
  celular: '912345678', email: `${marca}@prueba.local`, password: 'abcdefgh', aceptaPrivacidad: true };
const googleId = { emisor: 'https://accounts.google.com', sujeto: marca, correo: `${marca}@gmail.com`, correoAutoritativo: true };
const alta = (cambios: object = {}) => app.inject({ method: 'POST', url: '/api/auth/registro',
  payload: { ...datos, ...cambios }, remoteAddress: '198.51.100.57' });

before(async () => {
  await migrar(pool);
  const habilitado = env.googleHabilitado;
  try {
    env.googleHabilitado = true;
    app = await buildApp({ googleOidc: { autorizar: intento => `https://accounts.google.com/?state=${intento}`, intercambiar: async () => googleId } });
  } finally {
    env.googleHabilitado = habilitado;
  }
});

after(async () => {
  try {
    await pool.query('delete from "auditoriaRegistro" where "versionTerminos" like $1', [`${marca}%`]);
    await pool.query('delete from "identidadesGoogle" where sujeto=$1', [marca]);
    await pool.query('delete from users where email like $1', [`${marca}%`]);
    await pool.query('delete from "documentosConsentimiento" where version like $1', [`${marca}%`]);
  } finally {
    await app?.close(); await pool.end(); redis.disconnect();
  }
});

async function publicar(sufijo: string) {
  const version = `${marca}-${sufijo}`;
  await conTransaccion(pool, async cliente => {
    await cliente.query('update "documentosConsentimiento" set vigente=false where vigente and version like $1', [`${marca}%`]);
    await cliente.query(`insert into "documentosConsentimiento" (version,terminos,privacidad,vigente)
      values($1,'Términos ficticios','Tratamiento ficticio',true)`, [version]);
  });
  return version;
}

test('HU-57: alta con versión vigente y nueva aceptación tras el cambio del documento', async () => {
  const primera = await publicar('local-v1');
  const documento = await app.inject({ url: '/api/publico/terminos' });
  assert.deepEqual(documento.json().documento, { version: primera, terminos: 'Términos ficticios', privacidad: 'Tratamiento ficticio' });
  assert.equal((await alta({ aceptaPrivacidad: false, versionTerminos: primera })).statusCode, 422);
  assert.equal((await alta()).json().code, 'CONSENTIMIENTO_DESACTUALIZADO');
  const nueva = await alta({ versionTerminos: primera });
  assert.equal(nueva.statusCode, 201, nueva.body);
  const { token, usuario } = nueva.json();
  const headers = { authorization: `Bearer ${token}` };
  assert.equal((await app.inject({ url: '/api/inicio', headers })).statusCode, 200);
  const segunda = await publicar('local-v2');
  const lectura = await app.inject({ url: `/api/publico/terminos?version=${primera}` });
  assert.equal(lectura.json().documento.version, primera);
  await assert.rejects(pool.query('update "documentosConsentimiento" set terminos=$2 where version=$1', [primera, 'Modificación']), { code: '23514' });
  assert.equal((await app.inject({ url: '/api/auth/me', headers })).json().usuario.consentimientoPendiente, segunda);
  assert.equal((await app.inject({ url: '/api/inicio', headers })).json().code, 'CONSENTIMIENTO_PENDIENTE');

  const aceptar = (versionTerminos: string, aceptaPrivacidad = true) => app.inject({ method: 'POST', url: '/api/auth/consentimiento',
    payload: { versionTerminos, aceptaPrivacidad }, headers });
  assert.equal((await aceptar(primera)).statusCode, 409);
  assert.equal((await aceptar(segunda, false)).statusCode, 422);
  const respuestas = await Promise.all([aceptar(segunda), aceptar(segunda)]);
  assert.deepEqual(respuestas.map(respuesta => respuesta.statusCode), [204, 204]);
  assert.equal((await app.inject({ url: '/api/inicio', headers })).statusCode, 200);
  const historial = (await pool.query(`select accion,"versionTerminos", fecha,
    to_char(fecha at time zone 'America/Lima','YYYY-MM-DD HH24:MI:SS') as "fechaLima"
    from "auditoriaRegistro" where "usuarioId"=$1 order by id`, [usuario.id])).rows;
  assert.deepEqual(historial.map(fila => [fila.accion, fila.versionTerminos]), [['REGISTRO_DOCENTE', primera], ['ACEPTACION_TERMINOS', segunda]]);
  for (const fila of historial) assert.equal(fila.fechaLima, new Date(fila.fecha.getTime() - 5 * 3600_000).toISOString().slice(0, 19).replace('T', ' '));
});

test('HU-57: Google impide el alta sin consentimiento y restaura el intento si cambió la versión', async () => {
  const primera = await publicar('google-v1');
  const origin = new URL(env.FRONTEND_URL).origin;
  async function iniciarGoogle() {
    const inicio = await app.inject({ method: 'POST', url: '/api/auth/google/iniciar', headers: { origin }, payload: {} });
    assert.equal(inicio.statusCode, 200, inicio.body);
    const { intento } = inicio.json();
    const cookie = String(inicio.headers['set-cookie']).split(';', 1)[0]!;
    const callback = await app.inject({ url: `/api/auth/google/callback?state=${intento}&code=prueba`, headers: { cookie } });
    assert.equal(callback.statusCode, 303);
    const enviar = (ruta: string, datos: object = {}) => app.inject({ method: 'POST', url: `/api/auth/google/${ruta}`,
      headers: { cookie, origin }, payload: { ...datos, intento } });
    return enviar;
  }
  const enviar = await iniciarGoogle();
  assert.equal((await enviar('continuar')).json().paso, 'registro');
  const { nombres, apellidos, celular } = datos;
  const entrada = { dni: '00005712', nombres, apellidos, celular };
  assert.equal((await enviar('registrar', { ...entrada, versionTerminos: primera })).statusCode, 422);
  const segunda = await publicar('google-v2');
  assert.equal((await enviar('registrar', { ...entrada, aceptaPrivacidad: true, versionTerminos: primera })).json().code, 'CONSENTIMIENTO_DESACTUALIZADO');
  assert.equal((await pool.query('select 1 from users where email=$1', [googleId.correo])).rowCount, 0);
  const acceso = await enviar('registrar', { ...entrada, aceptaPrivacidad: true, versionTerminos: segunda });
  assert.equal(acceso.statusCode, 200, acceso.body);
  const { sesion } = acceso.json();
  const registro = await pool.query('select "versionTerminos" from "auditoriaRegistro" where "usuarioId"=$1', [sesion.usuario.id]);
  assert.deepEqual(registro.rows, [{ versionTerminos: segunda }]);
  const tercera = await publicar('google-v3');
  const repetir = await iniciarGoogle();
  const conocido = (await repetir('continuar')).json();
  assert.equal(conocido.paso, 'sesion');
  const me = await app.inject({ url: '/api/auth/me', headers: { authorization: `Bearer ${conocido.sesion.token}` } });
  assert.equal(me.json().usuario.consentimientoPendiente, tercera);
});
