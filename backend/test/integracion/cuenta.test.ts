import { inyectarConLegal } from "../legalFixtures.js";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { pool } from "../../src/shared/database.js";
import { migrar } from "../../src/shared/migraciones.js";
import { redis } from "../../src/shared/redis.js";
import { ensureAdminUser } from "../../src/routes/auth.routes.js";
import { sembrarUsuarios } from "../../src/seeds/usuariosSemilla.js";

const claveInicial = "ClaveDePruebaInicial";
const claveNueva = "ClaveDePruebaNueva";
const remitente = "hu28-alumno@prueba.local";
const alternativo = "hu28-alumno-nuevo@prueba.local";
const correos: { email: string; asunto: string; texto: string }[] = [];
const ids: string[] = [];
let app: FastifyInstance;
let alumno: string;
let admin: string;
let hash: string;

function pedir(method: "GET" | "POST" | "PATCH" | "PUT", url: string, payload?: object, sesion?: string, remoteAddress = "192.0.2.18") {
  return inyectarConLegal(app, { method, url, remoteAddress, ...(payload ? { payload } : {}),
    headers: sesion ? { authorization: `Bearer ${sesion}` } : {} });
}

const login = (email: string, password: string) => pedir("POST", "/api/auth/login", { email, password });
const tokenSesion = (id: string) => app.jwt.sign({ sub: id });

async function tokenEntregado(email: string, asunto: string, desde = 0) {
  for (let intento = 0; intento < 30; intento++) {
    const mensaje = correos.slice(desde).find(correo => correo.email === email && correo.asunto.startsWith(asunto));
    if (mensaje) {
      const enlace = new URL(mensaje.texto.match(/https?:\/\/\S+/)![0]!);
      assert.equal(enlace.origin, new URL(env.FRONTEND_URL).origin);
      assert.equal(enlace.search, "");
      const token = new URLSearchParams(enlace.hash.slice(1)).get("token");
      assert.ok(token);
      return token;
    }
    await setTimeout(20);
  }
  assert.fail("No se entregó el enlace de prueba");
}

async function cuenta(email: string, role: string, dni: string | null = null, clave: string | null = hash, activa = true) {
  const fila = (await pool.query<{ id: string }>(
    "insert into users(name,email,password_hash,role,dni,active) values('Persona de prueba',$1,$2,$3,$4,$5) returning id::text",
    [email, clave, role, dni, activa])).rows[0]!;
  ids.push(fila.id);
  return fila.id;
}

before(async () => {
  await migrar(pool);
  hash = await bcrypt.hash(claveInicial, 4);
  app = await buildApp({ enviarCorreoCuenta: async (email, asunto, texto) => { correos.push({ email, asunto, texto }); } });
  alumno = await cuenta(remitente, "agremiado", "49618223");
  admin = await cuenta("hu28-admin@prueba.local", "admin");
});

after(async () => {
  try {
    await pool.query("delete from users where id=any($1::bigint[])", [ids]);
  } finally {
    await app?.close();
    redis.disconnect();
    await pool.end();
  }
});

test("recuperación uniforme, token con huella y consumo concurrente de un solo uso", async () => {
  const inexistente = await pedir("POST", "/api/auth/recuperar", { email: "hu28-no-existe@prueba.local" });
  const anterior = await login(remitente, claveInicial);
  assert.equal(anterior.statusCode, 200, anterior.body);
  const sesion = anterior.json<{ token: string }>().token;
  const vigente = await pedir("POST", "/api/auth/recuperar", { email: remitente.toUpperCase() });
  assert.deepEqual([vigente.statusCode, vigente.body], [inexistente.statusCode, inexistente.body]);
  assert.equal(vigente.statusCode, 202);
  assert.equal(vigente.headers["cache-control"], "private, no-store");
  const token = await tokenEntregado(remitente, "Recupera");
  const huella = (await pool.query<{ huella: string }>('select huella from "enlacesCuenta" where "usuarioId"=$1', [alumno])).rows[0]?.huella;
  assert.equal(huella, createHash("sha256").update(token).digest("hex"));
  assert.notEqual(huella, token);
  assert.equal((await pedir("POST", "/api/auth/recuperar/confirmar", { token, password: claveInicial })).json().code, "CLAVE_REPETIDA");
  const resultados = await Promise.all([
    pedir("POST", "/api/auth/recuperar/confirmar", { token, password: claveNueva }),
    pedir("POST", "/api/auth/recuperar/confirmar", { token, password: claveNueva })
  ]);
  assert.deepEqual(resultados.map(respuesta => respuesta.statusCode).sort(), [200, 422]);
  assert.equal((await pedir("GET", "/api/auth/me", undefined, sesion)).statusCode, 401);
  assert.equal((await login(remitente, claveInicial)).statusCode, 401);
  const despues = await login(remitente, claveNueva);
  assert.equal(despues.statusCode, 200, despues.body);
  assert.doesNotMatch(despues.body, /versionSesion|password_hash/);
  assert.equal((await pedir("GET", "/api/auth/me", undefined, despues.json().token)).statusCode, 200);
});

test("caducidad, reenvío y cuentas que solo usan Google", async () => {
  const correo = "hu28-caducado@prueba.local";
  const id = await cuenta(correo, "agremiado");
  const google = "hu28-google@prueba.local";
  await cuenta(google, "agremiado", null, null);
  const inactivo = "hu28-inactivo@prueba.local";
  await cuenta(inactivo, "agremiado", null, hash, false);
  const indice = correos.length;
  for (const email of [google, inactivo, correo]) {
    assert.equal((await pedir("POST", "/api/auth/recuperar", { email })).statusCode, 202);
  }
  const anterior = await tokenEntregado(correo, "Recupera", indice);
  assert.ok(!correos.some(mensaje => mensaje.email === google || mensaje.email === inactivo));
  const reintento = correos.length;
  await pedir("POST", "/api/auth/recuperar", { email: correo });
  const nuevo = await tokenEntregado(correo, "Recupera", reintento);
  assert.notEqual(anterior, nuevo);
  assert.equal((await pedir("POST", "/api/auth/recuperar/confirmar", { token: anterior, password: claveNueva })).statusCode, 422);
  await pool.query('update "enlacesCuenta" set "venceEn"=now() - interval \'1 minute\' where "usuarioId"=$1', [id]);
  assert.equal((await pedir("POST", "/api/auth/recuperar/confirmar", { token: nuevo, password: claveNueva })).statusCode, 422);
  assert.equal((await login(correo, claveInicial)).statusCode, 200);
});

test("edición personal requiere sesión, protege nombre y DNI y verifica el nuevo correo", async () => {
  const respuesta = await login(remitente, claveNueva);
  const sesion = respuesta.json<{ token: string }>().token;
  assert.equal((await pedir("GET", "/api/perfil")).statusCode, 401);
  for (const campos of [{ nombre: "Otro" }, { dni: "49618224" }, { email: alternativo }, { rol: "admin" }]) {
    assert.equal((await pedir("PATCH", "/api/perfil", { celular: "987654321", ...campos }, sesion)).statusCode, 422);
  }
  const perfil = await pedir("PATCH", "/api/perfil", { celular: "987654321" }, sesion);
  assert.equal(perfil.statusCode, 200, perfil.body);
  assert.equal(perfil.json().celular, "987654321");
  assert.equal(perfil.json().dni, "49618223");
  assert.equal((await pedir("POST", "/api/perfil/correo", { email: alternativo, password: "Incorrecta" }, sesion)).statusCode, 422);
  assert.equal((await pedir("POST", "/api/perfil/correo", { email: "hu28-admin@prueba.local", password: claveNueva }, sesion)).statusCode, 409);
  assert.equal((await pedir("POST", "/api/perfil/correo", { email: alternativo, password: claveNueva }, sesion)).statusCode, 202);
  assert.equal((await pedir("GET", "/api/perfil", undefined, sesion)).json().email, remitente);
  const token = await tokenEntregado(alternativo, "Confirma");
  assert.equal((await pedir("POST", "/api/auth/recuperar/confirmar", { token, password: claveInicial })).statusCode, 422);
  assert.equal((await pedir("POST", "/api/perfil/correo/confirmar", { token })).statusCode, 200);
  assert.equal((await pedir("POST", "/api/perfil/correo/confirmar", { token })).statusCode, 422);
  assert.equal((await pedir("GET", "/api/perfil", undefined, sesion)).statusCode, 401);
  assert.equal((await login(remitente, claveNueva)).statusCode, 401);
  const actual = await login(alternativo, claveNueva);
  assert.equal(actual.statusCode, 200);
  assert.deepEqual((await pedir("GET", "/api/perfil", undefined, actual.json().token)).json(), {
    email: alternativo, nombre: "Persona de prueba", dni: "49618223", celular: "987654321", tieneContrasena: true
  });
});

test("el administrador puede corregir el DNI y el arranque no recrea su correo anterior", async () => {
  const edicion = { nombre: "Nombre corregido", dni: "49618225", rol: "agremiado", activo: true, motivo: "Corrección de padrón" };
  const titular = (await login(alternativo, claveNueva)).json().token;
  assert.equal((await pedir("PUT", `/api/usuarios/${alumno}`, edicion, titular)).statusCode, 403);
  const resultado = await pedir("PUT", `/api/usuarios/${alumno}`, edicion, tokenSesion(admin));
  assert.equal(resultado.statusCode, 200, resultado.body);
  assert.equal(resultado.json().email, alternativo);
  assert.equal((await pedir("GET", "/api/perfil", undefined, titular)).json().dni, edicion.dni);
  const inicial = (await pool.query<{ id: string; email: string }>('select id::text,email from users where "administradorInicial"')).rows[0]!;
  const nuevo = "hu28-inicial@prueba.local";
  try {
    const sesion = tokenSesion(inicial.id);
    const envio = await pedir("POST", "/api/perfil/correo", { email: nuevo, password: env.ADMIN_PASSWORD }, sesion);
    assert.equal(envio.statusCode, 202, envio.body);
    const token = await tokenEntregado(nuevo, "Confirma");
    assert.equal((await pedir("POST", "/api/perfil/correo/confirmar", { token })).statusCode, 200);
    await ensureAdminUser();
    await sembrarUsuarios(pool, { ...env, NODE_ENV: "production" });
    assert.equal((await pool.query("select 1 from users where lower(email)=$1", [inicial.email.toLowerCase()])).rowCount, 0);
    assert.equal((await login(nuevo, env.ADMIN_PASSWORD)).statusCode, 200);
  } finally {
    await pool.query("update users set email=$2 where id=$1", [inicial.id, inicial.email]);
  }
});

test("una identidad vinculada a Google vuelve a entrar con el correo actualizado", async contexto => {
  const email = "hu28-vinculado-google@prueba.local";
  const nuevo = "hu28-vinculado-nuevo@prueba.local";
  const id = await cuenta(email, "agremiado", null, null);
  const identidad = { emisor: "https://accounts.google.com", sujeto: "hu28-identidad-ficticia", correo: email, correoAutoritativo: true };
  await pool.query('insert into "identidadesGoogle"(emisor,sujeto,"usuarioId") values($1,$2,$3)',
    [identidad.emisor, identidad.sujeto, id]);
  const habilitado = env.googleHabilitado;
  env.googleHabilitado = true;
  let google: FastifyInstance;
  try {
    google = await buildApp({
      googleOidc: {
        autorizar: (state) => `https://accounts.google.com/?state=${state}`,
        intercambiar: async () => identidad
      },
      enviarCorreoCuenta: async (destino, asunto, texto) => { correos.push({ email: destino, asunto, texto }); }
    });
  } finally {
    env.googleHabilitado = habilitado;
  }
  contexto.after(() => google.close());
  const origen = new URL(env.FRONTEND_URL).origin;

  async function iniciarGoogle() {
    const inicio = await google.inject({ method: "POST", url: "/api/auth/google/iniciar", payload: {}, headers: { origin: origen } });
    assert.equal(inicio.statusCode, 200, inicio.body);
    const { intento } = inicio.json<{ intento: string }>();
    const cookie = String(inicio.headers["set-cookie"]).split(";", 1)[0]!;
    const retorno = await google.inject({ url: `/api/auth/google/callback?state=${intento}&code=prueba`, headers: { cookie } });
    assert.equal(retorno.statusCode, 303);
    const continuar = await google.inject({ method: "POST", url: "/api/auth/google/continuar", payload: { intento }, headers: { origin: origen, cookie } });
    assert.equal(continuar.statusCode, 200, continuar.body);
    return continuar.json<{ sesion: { token: string; usuario: { email: string } } }>().sesion;
  }

  const anterior = await iniciarGoogle();
  const solicitud = await inyectarConLegal(google, { method: "POST", url: "/api/perfil/correo", payload: { email: nuevo },
    headers: { authorization: `Bearer ${anterior.token}` } });
  assert.equal(solicitud.statusCode, 202, solicitud.body);
  const token = await tokenEntregado(nuevo, "Confirma");
  assert.equal((await pedir("POST", "/api/perfil/correo/confirmar", { token })).statusCode, 200);
  assert.equal((await pedir("GET", "/api/auth/me", undefined, anterior.token)).statusCode, 401);
  const actual = await iniciarGoogle();
  assert.equal(actual.usuario.email, nuevo);
  assert.equal((await pedir("GET", "/api/auth/me", undefined, actual.token)).statusCode, 200);
});
