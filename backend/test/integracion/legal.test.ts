import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { pool } from "../../src/shared/database.js";
import { redis } from "../../src/shared/redis.js";
import { migrar } from "../../src/shared/migraciones.js";
import { legalRepository, publicarLegal } from "../../src/repositories/legal/legalRepository.js";
import { prepararPublicacionLegal } from "../../src/services/legal/publicacionLegalService.js";
import { prepararLegalPrueba } from "../legalFixtures.js";

let app: FastifyInstance;
const marca = randomUUID();
const personas = new Map<string, { id: number; token: string }>();
const altas: number[] = [];
let revision: string;
const credencial = (cuenta: string) => ({ authorization: `Bearer ${personas.get(cuenta)!.token}` });
const consentimiento = () => ({ revisionLegal: revision, aceptaTerminos: true, aceptaPrivacidad: true });
const pedir = (cuenta: string, url: string) => app.inject({ url, headers: credencial(cuenta) });
const aceptar = (cuenta: string, entrada: object = consentimiento()) => app.inject({ method: "POST", url: "/api/auth/consentimientos", headers: credencial(cuenta), payload: entrada });
before(async () => {
  assert.equal(env.NODE_ENV, "test", "Requiere servicios desechables y NODE_ENV=test.");
  await migrar(pool);
  revision = (await prepararLegalPrueba()).revision;
  app = await buildApp();
  for (const role of ["admin", "agremiado", "instructor"]) {
    const persona = (await pool.query<{ id: number }>("insert into users(name,email,password_hash,role) values('Fixture legal',$1,'sin-acceso-por-clave',$2) returning id", [`legal-${marca}-${role}@prueba.local`, role])).rows[0]!;
    const token = app.jwt.sign({ sub: String(persona.id), jti: randomUUID() }, { expiresIn: env.JWT_EXPIRES_IN });
    personas.set(role, { id: Number(persona.id), token });
  }
});
after(async () => {
  try {
    const ids = [...personas.values()].map(p => p.id).concat(altas);
    if (ids.length) {
      await pool.query('delete from "aceptacionesLegales" where "usuarioId"=any($1::bigint[])', [ids]);
      await pool.query('delete from "auditoriaRegistro" where "usuarioId"=any($1::bigint[])', [ids]);
      await pool.query('delete from users where id=any($1::bigint[])', [ids]);
    }
    // Las versiones publicadas se conservan: la inmutabilidad también rige en este ensayo.
  } finally { try { await app?.close(); } finally { await pool.end(); redis.disconnect(); } }
});

test("B1/B4/B9: históricos pendientes, prioridades de rol y lectura pública sin aceptación", async () => {
  const me = await pedir("agremiado", "/api/auth/me");
  assert.equal(me.statusCode, 200);
  assert.equal(me.json().consentimiento.requiereAceptacion, true);
  assert.equal((await pedir("agremiado", "/api/participante/clases")).json().code, "CONSENTIMIENTO_PENDIENTE");
  assert.equal((await pedir("instructor", "/api/instructor/clases")).json().code, "CONSENTIMIENTO_PENDIENTE");
  assert.equal((await pedir("agremiado", "/api/usuarios")).json().code, "SIN_PERMISO");
  assert.equal((await pedir("admin", "/api/usuarios")).statusCode, 200);
  assert.equal((await app.inject({ url: "/api/legal/vigente" })).statusCode, 200);
  for (const cambio of [{ aceptaPrivacidad: false }, { aceptaTerminos: false }, { usuarioId: personas.get("instructor")!.id }, { fecha: "2020-01-01" }]) {
    assert.equal((await aceptar("agremiado", { ...consentimiento(), ...cambio })).statusCode, 422);
  }
  assert.equal((await aceptar("admin")).statusCode, 403);
  assert.equal((await pool.query('select 1 from "aceptacionesLegales" where "usuarioId"=$1', [personas.get("agremiado")!.id])).rowCount, 0);
});

test("B2/B5/B6: aceptación concurrente conserva una fila y primera hora de Lima", async () => {
  const respuestas = await Promise.all([aceptar("agremiado"), aceptar("agremiado")]);
  assert.deepEqual(respuestas.map(r => r.statusCode), [200, 200]);
  assert.deepEqual(respuestas[0]!.json(), respuestas[1]!.json());
  assert.match(respuestas[0]!.json().aceptadaEnLima, /-05:00$/);
  assert.equal((await pool.query('select 1 from "aceptacionesLegales" where "usuarioId"=$1 and revision=$2', [personas.get("agremiado")!.id, revision])).rowCount, 1);
  assert.equal((await pedir("agremiado", "/api/participante/clases")).statusCode, 200);
  assert.equal((await legalRepository.estado(personas.get("instructor")!.id)).revisionAceptada, null);
});

test("B4/B6/B7: publicación espera a la aceptación, conserva bytes y vuelve a exigir con el mismo JWT", async () => {
  const anterior = await legalRepository.vigente();
  assert.ok(anterior);
  const cliente = await pool.connect();
  const paquete = prepararPublicacionLegal({ ...(() => {
    const { huella, ...texto } = anterior.terminos;
    const { huella: otraHuella, ...privacidad } = anterior.privacidad;
    return { terminos: { ...texto, version: 'fixture-nueva', contenido: 'Nueva versión sintética de integración.' }, privacidad };
  })(), revision: randomUUID(), estado: "APROBADO", referenciaAprobacion: "FIXTURE-SINTETICO-NO-APROBACION" });
  let publicacion: ReturnType<typeof publicarLegal> | undefined;
  try {
    await cliente.query("begin");
    await cliente.query('select id from "politicaLegal" where id=true for share');
    const pid = (await cliente.query<{ pid: number }>('select pg_backend_pid() as pid')).rows[0]!.pid;
    publicacion = publicarLegal(paquete);
    const limite = Date.now() + 5000;
    let esperando = false;
    while (Date.now() < limite) {
      esperando = (await pool.query<{ espera: boolean }>('select exists(select 1 from pg_stat_activity where $1=any(pg_blocking_pids(pid))) as espera', [pid])).rows[0]!.espera;
      if (esperando) break;
      await new Promise(resolver => setTimeout(resolver, 20));
    }
    assert.ok(esperando, "La publicación debe esperar al bloqueo de nuestra transacción.");
    await cliente.query("commit");
    await publicacion;
  } finally { await cliente.query("rollback"); cliente.release(); await publicacion; }
  const obsoleta = await aceptar("agremiado");
  assert.equal(obsoleta.statusCode, 409);
  assert.equal(obsoleta.json().code, "VERSION_LEGAL_CAMBIO");
  assert.equal((await pedir("agremiado", "/api/participante/clases")).json().code, "CONSENTIMIENTO_PENDIENTE");
  assert.deepEqual(await legalRepository.version(anterior.revision), anterior);
  assert.equal((await publicarLegal(paquete)).creada, false);
  await assert.rejects(publicarLegal({ ...paquete, terminos: { ...paquete.terminos, contenido: 'Alteración' } }), { code: "VERSION_LEGAL_INMUTABLE" });
  await assert.rejects(pool.query('update "versionesLegales" set "referenciaAprobacion"=\'cambio\' where revision=$1', [anterior.revision]));
  revision = paquete.revision;
  assert.equal((await aceptar("agremiado")).statusCode, 200);
});

test("B1/B2/B6: alta clásica valida en API y guarda cuenta, auditoría y aceptación juntas", async () => {
  const entrada = { dni: '00005701', nombres: 'Fixture', apellidos: 'Legal', celular: '987654321', password: 'abcdefgh',
    email: `legal-${marca}-alta@prueba.local`, ...consentimiento() };
  const registrar = (payload: object) => app.inject({ method: "POST", url: "/api/auth/registro", payload });
  assert.equal((await registrar({ ...entrada, aceptaTerminos: false })).statusCode, 422);
  assert.equal((await registrar({ ...entrada, revisionLegal: randomUUID() })).statusCode, 409);
  assert.equal((await pool.query('select 1 from users where email=$1', [entrada.email])).rowCount, 0);
  const alta = await registrar(entrada);
  assert.equal(alta.statusCode, 201, alta.body);
  altas.push(Number(alta.json().usuario.id));
  const prueba = await pool.query(`select a.revision::text, r."versionAviso" from "aceptacionesLegales" a
    join "auditoriaRegistro" r on r."usuarioId"=a."usuarioId" where a."usuarioId"=$1`, [altas.at(-1)]);
  assert.equal(prueba.rowCount, 1);
  assert.equal(prueba.rows[0].revision, revision);
  assert.equal(prueba.rows[0].versionAviso, `/api/legal/versiones/${revision}`);
  assert.equal((await registrar(entrada)).statusCode, 409);
});

test("B5/B9: logout está disponible pendiente y el token revocado deja de servir", async () => {
  const sesion = await pedir("instructor", "/api/auth/me");
  assert.equal(sesion.statusCode, 200, sesion.body);
  assert.equal(sesion.json().consentimiento.requiereAceptacion, true);
  const salida = await app.inject({ method: "POST", url: "/api/auth/logout", headers: credencial("instructor") });
  assert.equal(salida.statusCode, 204, salida.body);
  assert.equal((await aceptar("instructor")).statusCode, 401);
});

test("B6: fallo al persistir evidencia revierte también cuenta y auditoría", async () => {
  const email = `legal-${marca}-rollback@prueba.local`;
  await pool.query('alter table "aceptacionesLegales" add constraint "falloFixtureHu57" check(false) not valid');
  try {
    const respuesta = await app.inject({ method: "POST", url: "/api/auth/registro", payload: {
      email, dni: '00005703', nombres: 'Fixture', apellidos: 'Rollback', celular: '987654321', password: 'abcdefgh', ...consentimiento()
    } });
    assert.equal(respuesta.statusCode, 500);
    assert.equal((await pool.query('select id from users where email=$1', [email])).rowCount, 0);
  } finally { await pool.query('alter table "aceptacionesLegales" drop constraint "falloFixtureHu57"'); }
});
