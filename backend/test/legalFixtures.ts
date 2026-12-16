import assert from "node:assert/strict";
import type { FastifyInstance, InjectOptions } from "fastify";
import { env } from "../src/config/env.js";
import { pool } from "../src/shared/database.js";
import { legalRepository, publicarLegal } from "../src/repositories/legal/legalRepository.js";
import { prepararPublicacionLegal } from "../src/services/legal/publicacionLegalService.js";

export const revisionLegalPrueba = "57c54000-0000-4000-8000-000000000001";
export async function prepararLegalPrueba() {
  assert.equal(env.NODE_ENV, "test", "Los fixtures legales solo se usan con NODE_ENV=test y servicios desechables.");
  let vigente = await legalRepository.vigente();
  if (!vigente) {
    const texto = { version: "fixture-1", titulo: "Texto sintético de prueba", contenido: "Solo fixtures automatizados; sin validez institucional." };
    await publicarLegal(prepararPublicacionLegal({ revision: revisionLegalPrueba, estado: "APROBADO",
      referenciaAprobacion: "FIXTURE-SINTETICO-NO-APROBACION-CPPP", terminos: texto, privacidad: texto }));
    vigente = await legalRepository.vigente();
  }
  return vigente!;
}

/**
 * Precondición explícita de historias anteriores: su actor sintético acepta el texto
 * de prueba antes del caso de negocio. HU-57 usa app.inject directo para probar el bloqueo.
 * No altera guard, roles, códigos de error ni campos inválidos suministrados por el test.
 */
export async function inyectarConLegal(app: FastifyInstance, opciones: InjectOptions) {
  const vigente = await prepararLegalPrueba();
  const cabecera = opciones.headers?.authorization;
  if (typeof cabecera === "string") {
    let sujeto: number | null = null;
    try { sujeto = Number(app.jwt.verify<{ sub: string }>(cabecera.replace(/^Bearer\s+/i, "")).sub); } catch { /* Un JWT inválido conserva el 401 del caso original. */ }
    if (sujeto && Number.isInteger(sujeto)) {
      const persona = (await pool.query("select id from users where id=$1 and active and role in ('agremiado','instructor')", [sujeto])).rows[0];
      if (persona) await legalRepository.aceptar(sujeto, vigente.revision);
    }
  }
  const cuerpo = opciones.payload;
  const alta = opciones.url === "/api/auth/registro" || opciones.url === "/api/auth/google/registrar";
  const entrada = alta && typeof cuerpo === "object" && cuerpo !== null && !Array.isArray(cuerpo)
    ? { ...opciones, payload: { aceptaTerminos: true, revisionLegal: vigente.revision, ...cuerpo } } : opciones;
  return app.inject(entrada);
}
