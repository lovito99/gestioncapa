import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { test } from "node:test";
import Fastify, { LogController } from "fastify";
import { proxyDeConfianza, registerHttpPlugins } from "../src/plugins/http.js";
import { registrarAuditoria } from "../src/plugins/auditoria.js";

const origen = "https://aula.example.org";

test("producción rechaza HTTP y solo acepta CORS del frontend mediante el proxy configurado", async (contexto) => {
  const proxy = "192.0.2.8";
  const esProxy = proxyDeConfianza(proxy);
  const app = Fastify({ trustProxy: (direccion, salto) => salto === 0 && esProxy(direccion) });
  contexto.after(() => app.close());
  await registerHttpPlugins(app, {
    NODE_ENV: "production",
    FRONTEND_URL: origen,
    JWT_SECRET: "clave-de-prueba-sin-uso-en-produccion",
    proxyHttpsConfiable: proxy
  });
  app.get("/health", async request => ({ ip: request.ip }));

  for (const [remoteAddress, protocolo] of [
    ["192.0.2.9", "https"], ["192.0.2.8", "http"], ["192.0.2.8", "https,http"]
  ] as const) {
    const respuesta = await app.inject({ url: "/health", remoteAddress, headers: { "x-forwarded-proto": protocolo } });
    assert.equal(respuesta.statusCode, 403);
  }
  for (const origin of [origen, "https://ajeno.example.org"]) {
    const respuesta = await app.inject({
      url: "/health", remoteAddress: "::ffff:192.0.2.8",
      headers: { origin, "x-forwarded-proto": "https", "x-forwarded-for": "198.51.100.8" }
    });
    assert.equal(respuesta.statusCode, 200);
    assert.equal(respuesta.json().ip, "198.51.100.8");
    assert.equal(respuesta.headers["access-control-allow-origin"], origin === origen ? origen : undefined);
    assert.equal(respuesta.headers["x-content-type-options"], "nosniff");
    assert.ok(respuesta.headers["strict-transport-security"]);
  }
  assert.ok(proxyDeConfianza("2001:0DB8:0000:0000:0000:0000:0000:0001")("2001:db8::1"));
  const preflight = await app.inject({
    method: "OPTIONS", url: "/health", remoteAddress: proxy,
    headers: { origin: origen, "access-control-request-method": "GET", "x-forwarded-proto": "https" }
  });
  assert.equal(preflight.statusCode, 204);
});

test("audita un login rechazado y una acción administrativa sin registrar entradas privadas", async (contexto) => {
  const lineas: string[] = [];
  const destino = new Writable({
    write(trozo, codificacion, listo) { lineas.push(String(trozo)); listo(); }
  });
  const app = Fastify({
    logController: new LogController({ disableRequestLogging: true }),
    logger: { stream: destino, level: "error" }
  });
  contexto.after(() => app.close());
  registrarAuditoria(app);
  app.post("/api/auth/login", async (solicitud, respuesta) => respuesta.code(401).send());
  app.put("/api/usuarios/:id", async (solicitud) => {
    solicitud.usuario = { id: 8, name: "Persona de prueba", email: "privado@example.org", role: "admin" };
    return { actualizado: true };
  });
  await app.inject({ method: "POST", url: "/api/auth/login", payload: { password: "valor-privado-de-prueba" } });
  await app.inject({ method: "PUT", url: "/api/usuarios/17?token=valor-privado-de-prueba" });

  const eventos = lineas.map(linea => JSON.parse(linea));
  assert.deepEqual(eventos.map(e => [e.evento, e.ruta, e.estado, e.actorId]), [
    ["accesoFallido", "/api/auth/login", 401, undefined],
    ["accionAdministrativa", "/api/usuarios/:id", 200, 8]
  ]);
  assert.ok(eventos.every(e => e.reqId));
  assert.doesNotMatch(lineas.join(""), /valor-privado|privado@example|Persona de prueba/);
});
