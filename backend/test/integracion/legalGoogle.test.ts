import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { generateKeyPair, SignJWT } from "jose";
import { buildApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { origenGoogle, validarIdentidadGoogle } from "../../src/providers/auth/googleOidc.js";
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
const vinculado = `hu41-${marca}@gmail.com`;
const cliente = "fixture-legal";
const origen = new URL(env.FRONTEND_URL).origin;
const configuracionAnterior = { habilitado: env.googleHabilitado, cliente: env.googleClienteId, secreto: env.googleClienteSecreto };
const post = (accion: string, payload: object, cookie = '') => app.inject({ method: "POST", url: `/api/auth/google/${accion}`, payload, headers: { origin: origen, cookie } });
before(async () => {
  assert.equal(env.NODE_ENV, "test");
  await migrar(pool); revision = (await prepararLegalPrueba()).revision;
  env.googleHabilitado = true; env.googleClienteId = cliente; env.googleClienteSecreto = 'secreto-sintetico-legal-google';
  await pool.query(`with cuenta as (
    insert into users(name,email,password_hash,role) values ('Docente',$1,'sin-clave','agremiado') returning id
  ) insert into "identidadesGoogle"(emisor,sujeto,"usuarioId") select $2,$3,id from cuenta`,
  [vinculado, origenGoogle, marca]);
  const claves = await generateKeyPair("RS256");
  const ajenas = await generateKeyPair("RS256");
  app = await buildApp({ googleOidc: {
    autorizar: state => `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`,
    async intercambiar(codigo, nonce) {
      const nuevo = codigo === "nuevo";
      const token = await new SignJWT({ email: nuevo ? correo : vinculado, email_verified: true, nonce })
        .setProtectedHeader({ alg: "RS256" }).setIssuer(origenGoogle).setAudience(cliente)
        .setSubject(nuevo ? `nuevo-${marca}` : marca).setIssuedAt().setExpirationTime("5m")
        .sign(codigo === "invalido" ? ajenas.privateKey : claves.privateKey);
      return validarIdentidadGoogle(token, cliente, nonce, claves.publicKey);
    }
  } });
});
after(async () => {
  try {
    const ids = (await pool.query('select id from users where email in ($1,$2)', [correo, vinculado])).rows.map(p => p.id);
    await pool.query('delete from "aceptacionesLegales" where "usuarioId"=any($1::bigint[])', [ids]);
    await pool.query('delete from "auditoriaRegistro" where "usuarioId"=any($1::bigint[])', [ids]);
    await pool.query('delete from users where id=any($1::bigint[])', [ids]);
  } finally {
    env.googleHabilitado = configuracionAnterior.habilitado;
    env.googleClienteId = configuracionAnterior.cliente; env.googleClienteSecreto = configuracionAnterior.secreto;
    try { await app?.close(); } finally { await pool.end(); redis.disconnect(); }
  }
});

async function ingresar(codigo: "valido" | "invalido" | "nuevo") {
  const inicio = await post('iniciar', {});
  assert.equal(inicio.statusCode, 200);
  const intento = inicio.json().intento;
  const cookie = String(inicio.headers['set-cookie']).split(';')[0]!;
  const callback = await app.inject({ url: `/api/auth/google/callback?${new URLSearchParams({ state: intento, code: codigo })}`, headers: { cookie } });
  assert.equal(callback.statusCode, 303);
  return { intento, cookie, respuesta: await post('continuar', { intento }, cookie) };
}

test("HU-41: el ID token válido de una identidad vinculada inicia una sesión de la cuenta local", async () => {
  const { respuesta } = await ingresar("valido");
  assert.equal(respuesta.statusCode, 200);
  assert.equal(respuesta.json().paso, "sesion");
  const perfil = await app.inject({ url: "/api/auth/me", headers: { authorization: `Bearer ${respuesta.json().sesion.token}` } });
  assert.equal(perfil.statusCode, 200);
  assert.equal(perfil.json().user.email, vinculado);
  assert.equal(perfil.json().user.role, "agremiado");
});

test("HU-41: una firma ajena impide el acceso incluso con una identidad vinculada", async () => {
  const { respuesta } = await ingresar("invalido");
  assert.equal(respuesta.statusCode, 503);
  assert.equal(respuesta.json().code, "GOOGLE_NO_DISPONIBLE");
  assert.equal(respuesta.json().sesion, undefined);
});

test("HU-41 y B1/B2/B4/B6: correo no registrado requiere alta y consentimiento, con reintento ante revisión obsoleta", async () => {
  const { intento, cookie, respuesta } = await ingresar("nuevo");
  assert.equal(respuesta.statusCode, 200);
  assert.deepEqual(respuesta.json(), { paso: "registro", correo, curso: null });
  assert.equal((await pool.query("select 1 from users where email=$1", [correo])).rowCount, 0);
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
