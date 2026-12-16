import assert from "node:assert/strict";
import { test } from "node:test";
import { crearLegalService } from "../src/services/legal/legalService.js";
import { prepararPublicacionLegal } from "../src/services/legal/publicacionLegalService.js";
import { esquemaConsentimiento } from "../src/dto/legal/legalDto.js";
import { esquemaRegistro } from "../src/dto/auth/authDto.js";
import { esquemaAltaGoogle } from "../src/dto/auth/authGoogleDto.js";

const revision = "57c54000-0000-4000-8000-000000000001";
const texto = { version: "1", titulo: "Texto sintético", contenido: "Contenido exclusivo de prueba." };
const artefacto = { revision, estado: "APROBADO", referenciaAprobacion: "ACTA-PRUEBA", terminos: texto, privacidad: texto };

test("B1: registro clásico y Google requieren las dos decisiones y la revisión mostrada", () => {
  const perfil = { dni: "00005702", nombres: "Prueba", apellidos: "Local", celular: "987654321" };
  const decisiones = { aceptaTerminos: true, aceptaPrivacidad: true, revisionLegal: revision };
  for (const [esquema, acceso] of [
    [esquemaRegistro, { email: "prueba@prueba.local", password: "abcdefgh" }],
    [esquemaAltaGoogle, { intento: "a".repeat(43) }]
  ] as const) {
    const entrada = { ...perfil, ...acceso, ...decisiones };
    assert.ok(esquema.safeParse(entrada).success);
    for (const cambio of [{ aceptaTerminos: false }, { aceptaPrivacidad: false }, { aceptaTerminos: undefined },
      { aceptaPrivacidad: undefined }, { revisionLegal: undefined }, { revisionLegal: "v1" }, { aceptadaEn: "2026-12-01" }]) {
      assert.equal(esquema.safeParse({ ...entrada, ...cambio }).success, false);
    }
  }
});

test("B7: el paquete no puede conservar los marcadores de aprobación, versión o título del borrador", () => {
  for (const cambio of [
    { referenciaAprobacion: "PENDIENTE-CPPP" },
    { terminos: { ...texto, version: "borrador-hu57-1" } },
    { privacidad: { ...texto, titulo: "[CPPP: completar]" } }
  ]) {
    assert.throws(() => prepararPublicacionLegal({ ...artefacto, ...cambio }), { name: "ZodError" });
  }
});

test("B1: no se puede aceptar sin ambas decisiones o aportar identidad/fecha", () => {
  const entrada = { revisionLegal: revision, aceptaPrivacidad: true, aceptaTerminos: true };
  assert.ok(esquemaConsentimiento.safeParse(entrada).success);
  for (const cambio of [{ aceptaTerminos: false }, { aceptaPrivacidad: false }, { revisionLegal: "" }, { usuarioId: 9 }, { fecha: "2020-01-01" }]) {
    assert.equal(esquemaConsentimiento.safeParse({ ...entrada, ...cambio }).success, false);
  }
});

test("B7: publicación calcula huellas y rechaza borradores, marcadores o contenido alterado", () => {
  const paquete = prepararPublicacionLegal(artefacto);
  assert.match(paquete.terminos.huella, /^[a-f0-9]{64}$/);
  assert.equal(paquete.terminos.contenido, texto.contenido);
  assert.equal(paquete.terminos.huella, paquete.privacidad.huella);
  assert.throws(() => prepararPublicacionLegal({ ...artefacto, estado: "BORRADOR" }));
  assert.throws(() => prepararPublicacionLegal({ ...artefacto, terminos: { ...texto, contenido: "[CPPP: completar]" } }));
  assert.throws(() => prepararPublicacionLegal({ ...artefacto, referenciaAprobacion: "" }));
  assert.notEqual(prepararPublicacionLegal({ ...artefacto, terminos: { ...texto, contenido: "Otro texto" } }).terminos.huella, paquete.terminos.huella);
});

test("B4/B8: sin versión se falla cerrado para afectados, ADMIN queda fuera sin aceptación inventada", async () => {
  const legal = crearLegalService({
    vigente: async () => null, version: async () => null,
    estado: async () => ({ revisionVigente: null, revisionAceptada: null, aceptadaEnLima: null }),
    aceptar: async () => { throw new Error("no utilizado"); }
  });
  assert.deepEqual(await legal.estado({ id: 1, role: "admin" }), {
    aplica: false, requiereAceptacion: false, disponible: true,
    revisionVigente: null, revisionAceptada: null, aceptadaEnLima: null
  });
  await assert.rejects(legal.vigente(), { code: "DOCUMENTO_LEGAL_NO_DISPONIBLE", status: 503 });
  await assert.rejects(legal.exigir({ id: 2, role: "instructor" }), { status: 503 });
  await assert.rejects(legal.version(revision), { status: 404 });
});

test("B4/B5: el estado se consulta en cada petición y la aceptación pertenece al titular", async () => {
  let aceptada: string | null = null;
  let titular = 0;
  const legal = crearLegalService({
    vigente: async () => null, version: async () => null,
    estado: async () => ({ revisionVigente: revision, revisionAceptada: aceptada, aceptadaEnLima: aceptada ? "2026-12-14T10:00:00-05:00" : null }),
    aceptar: async (id, actual) => { titular = id; aceptada = actual; return { revisionLegal: actual, aceptadaEnLima: "2026-12-14T10:00:00-05:00" }; }
  });
  const usuario = { id: 20, role: "agremiado" };
  await assert.rejects(legal.exigir(usuario), { status: 403, code: "CONSENTIMIENTO_PENDIENTE" });
  await legal.aceptar(usuario, { revisionLegal: revision, aceptaPrivacidad: true, aceptaTerminos: true });
  assert.equal(titular, 20);
  await legal.exigir(usuario);
  aceptada = null;
  await assert.rejects(legal.exigir(usuario), { status: 403 });
  await assert.rejects(legal.aceptar({ id: 1, role: "admin" }, { revisionLegal: revision, aceptaPrivacidad: true, aceptaTerminos: true }), { status: 403 });
});
