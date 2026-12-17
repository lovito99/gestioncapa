import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { pool } from "../../src/shared/database.js";
import { migrar } from "../../src/shared/migraciones.js";
import { redis } from "../../src/shared/redis.js";
import { prepararLegalPrueba } from "../legalFixtures.js";
import { publicarLegal } from "../../src/repositories/legal/legalRepository.js";
import { prepararPublicacionLegal } from "../../src/services/legal/publicacionLegalService.js";

let app: FastifyInstance;
let revision: string;
const marca = randomUUID();
const correo = `hu57-${marca}@gmail.com`;
const origen = new URL(env.FRONTEND_URL).origin;
const configuracionAnterior = { habilitado: env.googleHabilitado, cliente: env.googleClienteId, secreto: env.googleClienteSecreto };
const post = (accion: string, payload: object, cookie = '') => app.inject({ method: "POST", url: `/api/auth/google/${accion}`, payload, headers: { origin: origen, cookie } });
before(async () => {
  assert.equal(env.NODE_ENV, "test");
  await migrar(pool); revision = (await prepararLegalPrueba()).revision;
  env.googleHabilitado = true; env.googleClienteId = 'fixture-legal'; env.googleClienteSecreto = 'secreto-sintetico-legal-google';
  app = await buildApp({ googleOidc: {
    autorizar: state => `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`,
    intercambiar: async codigo => ({ emisor: 'https://accounts.google.com', sujeto: codigo, correo, correoAutoritativo: true })
  } });
});
after(async () => {
  try {
    const ids = (await pool.query('select id from users where email=$1', [correo])).rows.map(p => p.id);
    await pool.query('delete from "aceptacionesLegales" where "usuarioId"=any($1::bigint[])', [ids]);
    await pool.query('delete from "auditoriaRegistro" where "usuarioId"=any($1::bigint[])', [ids]);
    await pool.query('delete from users where id=any($1::bigint[])', [ids]);
  } finally {
    env.googleHabilitado = configuracionAnterior.habilitado;
    env.googleClienteId = configuracionAnterior.cliente; env.googleClienteSecreto = configuracionAnterior.secreto;
    try { await app?.close(); } finally { await pool.end(); redis.disconnect(); }
  }
});

test("B1/B2/B4/B6: Google no crea cuenta sin consentir; revisión obsoleta permite reintentar el mismo intento", async () => {
  const inicio = await post('iniciar', {});
  assert.equal(inicio.statusCode, 200);
  const intento = inicio.json().intento;
  const cookie = String(inicio.headers['set-cookie']).split(';')[0]!;
  const callback = await app.inject({ url: `/api/auth/google/callback?${new URLSearchParams({ state: intento, code: marca })}`, headers: { cookie } });
  assert.equal(callback.statusCode, 303);
  assert.equal((await post('continuar', { intento }, cookie)).json().paso, 'registro');
  const entrada = { intento, dni: '00005702', nombres: 'Fixture', apellidos: 'Google', celular: '987654321',
    gradoAcademico: 'LICENCIATURA', especialidad: 'Comunicación', tieneTitulo: true, numeroTitulo: '00059-P',
    revisionLegal: revision, aceptaTerminos: true, aceptaPrivacidad: true };
  assert.equal((await post('registrar', { ...entrada, numeroTitulo: '' }, cookie)).statusCode, 422);
  assert.equal((await post('registrar', { ...entrada, aceptaPrivacidad: false }, cookie)).statusCode, 422);
  const navegador = cookie.slice(cookie.indexOf('=') + 1);
  const clave = `gestioncapa:${env.DB_NAME}:acceso:google:intento:${createHash('sha256').update(navegador).digest('hex')}`;
  const plazoAnterior = await redis.pttl(clave);
  assert.equal((await post('registrar', { ...entrada, revisionLegal: randomUUID() }, cookie)).statusCode, 409);
  const plazoPosterior = await redis.pttl(clave);
  assert.ok(plazoPosterior > 60_000 && plazoPosterior > plazoAnterior - 10_000, 'No reducir a un minuto el plazo original para volver a leer.');
  assert.equal((await pool.query('select id from users where email=$1', [correo])).rowCount, 0);
  const alta = await post('registrar', entrada, cookie);
  assert.equal(alta.statusCode, 200, alta.body);
  const sesion = alta.json().sesion;
  const perfil = await app.inject({ url: '/api/perfil', headers: { authorization: `Bearer ${sesion.token}` } });
  assert.equal(perfil.json().numeroTitulo, entrada.numeroTitulo);
  assert.equal(perfil.json().gradoAcademico, entrada.gradoAcademico);
  assert.equal(perfil.json().especialidad, entrada.especialidad);
  assert.equal(perfil.json().tieneTitulo, true);
  const persistida = await pool.query(`select a.revision::text from "aceptacionesLegales" a
    join "identidadesGoogle" g on g."usuarioId"=a."usuarioId" where g."usuarioId"=$1`, [sesion.usuario.id]);
  assert.deepEqual(persistida.rows, [{ revision }]);
  const texto = { version: 'fixture-google-2', titulo: 'Prueba', contenido: 'Cambio sintético para comprobar renovación con JWT Google.' };
  await publicarLegal(prepararPublicacionLegal({ revision: randomUUID(), estado: 'APROBADO', referenciaAprobacion: 'FIXTURE-NO-APROBACION', terminos: texto, privacidad: texto }));
  const headers = { authorization: `Bearer ${sesion.token}` };
  assert.equal((await app.inject({ url: '/api/auth/me', headers })).json().consentimiento.requiereAceptacion, true);
  assert.equal((await app.inject({ url: '/api/participante/clases', headers })).json().code, 'CONSENTIMIENTO_PENDIENTE');
});
