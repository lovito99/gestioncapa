import assert from "node:assert/strict";
import { test } from "node:test";
import Fastify from "fastify";
import jwt from "@fastify/jwt";
import { registrarAutorizacion } from "../src/plugins/autorizacion.js";
import { registrarErrores } from "../src/plugins/errores.js";
import { crearLegalService } from "../src/services/legal/legalService.js";
import { legalController } from "../src/controllers/legal/legalController.js";
import type { EstadoBaseLegal } from "../src/entities/legal/legal.js";

test("B4/B5/B9: guard real, excepciones exactas, roles y revocación sin servicios externos", async () => {
  const revision = "57c54000-0000-4000-8000-000000000001";
  let actual = revision;
  const aceptadas = new Map<number, string>();
  const revocados = new Set<string>();
  const personas = new Map([ [1, { id: 1, versionSesion: 3, role: 'agremiado', name: 'Fixture', email: 'uno@prueba.local' }],
    [2, { id: 2, versionSesion: 0, role: 'admin', name: 'Fixture', email: 'dos@prueba.local' }],
    [3, { id: 3, versionSesion: 0, role: 'instructor', name: 'Fixture', email: 'tres@prueba.local' }] ]);
  const estado = async (id: number): Promise<EstadoBaseLegal> => ({ revisionVigente: actual, revisionAceptada: aceptadas.get(id) ?? null, aceptadaEnLima: null });
  const legal = crearLegalService({ vigente: async () => null, version: async () => null, estado,
    aceptar: async (id, revisionLegal) => { aceptadas.set(id, revisionLegal); return { revisionLegal, aceptadaEnLima: '2026-12-14T10:00:00-05:00' }; } });
  const app = Fastify();
  await app.register(jwt, { secret: 'secreto-sintetico-unitario-hu57' });
  registrarErrores(app);
  registrarAutorizacion(app, async id => personas.get(id) ?? null, { exigirConsentimiento: legal.exigir, tokenRevocado: async token => revocados.has(token) });
  app.get('/api/auth/me', request => legal.estado(request.usuario!));
  app.get('/api/participante/clases', () => []);
  app.get('/api/instructor/clases', () => []);
  app.get('/api/usuarios', () => []);
  app.post('/api/auth/logout', (request, reply) => { revocados.add(request.headers.authorization!.slice(7)); return reply.code(204).send(); });
  await app.register(legalController(legal));
  await app.ready();
  const token = app.jwt.sign({ sub: '1', versionSesion: 3 }, { expiresIn: '1h' });
  const headers = { authorization: `Bearer ${token}` };
  try {
    assert.equal((await app.inject({ url: '/api/participante/clases' })).statusCode, 401);
    const anterior = app.jwt.sign({ sub: '1', versionSesion: 2 });
    assert.equal((await app.inject({ url: '/api/auth/me', headers: { authorization: `Bearer ${anterior}` } })).statusCode, 401);
    assert.equal((await app.inject({ url: '/api/participante/clases', headers })).json().code, 'CONSENTIMIENTO_PENDIENTE');
    assert.equal((await app.inject({ url: '/api/usuarios', headers })).json().code, 'SIN_PERMISO');
    assert.equal((await app.inject({ url: '/api/auth/me', headers })).statusCode, 200);
    assert.equal((await app.inject({ url: '/api/instructor/clases', headers: { authorization: `Bearer ${app.jwt.sign({ sub: '3' })}` } })).statusCode, 403);
    assert.equal((await app.inject({ url: '/api/usuarios', headers: { authorization: `Bearer ${app.jwt.sign({ sub: '2' })}` } })).statusCode, 200);
    const aceptar = (payload: object) => app.inject({ method: 'POST', url: '/api/auth/consentimientos', headers, payload });
    assert.equal((await aceptar({ revisionLegal: revision, aceptaTerminos: false, aceptaPrivacidad: true })).statusCode, 422);
    assert.equal((await aceptar({ revisionLegal: revision, aceptaTerminos: true, aceptaPrivacidad: true })).statusCode, 200);
    assert.equal((await app.inject({ url: '/api/participante/clases', headers })).statusCode, 200);
    actual = '57c54000-0000-4000-8000-000000000002';
    assert.equal((await app.inject({ url: '/api/participante/clases', headers })).statusCode, 403);
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/logout', headers })).statusCode, 204);
    assert.equal((await aceptar({ revisionLegal: actual, aceptaTerminos: true, aceptaPrivacidad: true })).statusCode, 401);
  } finally { await app.close(); }
});
