import assert from "node:assert/strict";
import { test } from "node:test";
import type { IntentoGoogle } from "../src/entities/auth/identidadGoogle.js";
import { crearAuthGoogleService } from "../src/services/auth/authGoogleService.js";
import { ErrorAplicacion } from "../src/shared/errorAplicacion.js";

test("B6: el rechazo legal conserva la identidad durante el plazo original, sin prolongarlo", async () => {
  const revisionAnterior = "57c54000-0000-4000-8000-000000000001";
  const revisionActual = "57c54000-0000-4000-8000-000000000002";
  let ahora = 0;
  let venceEn = 600_000;
  let registro: IntentoGoogle | null = { fase: "identidad", curso: null, correoConfirmado: true,
    identidad: { emisor: "https://accounts.google.com", sujeto: "fixture", correo: "fixture@gmail.com", correoAutoritativo: true } };
  const valor = () => JSON.stringify(registro);
  const google = crearAuthGoogleService({
    secreto: "secreto-sintetico-hu57", auth: { login: async () => ({ tipo: "credencialesInvalidas" }) },
    proveedor: { autorizar: () => "https://accounts.google.com", intercambiar: async () => { throw new Error("no utilizado"); } },
    cuentas: {
      vinculada: async () => null, porCorreo: async () => null, vincular: async () => null,
      registrar: async (identidad, perfil, limite, consentimiento) => {
        if (consentimiento.revisionLegal !== revisionActual) throw new ErrorAplicacion(409, "VERSION_LEGAL_CAMBIO", "Revisión sustituida.");
        return { id: 20, name: perfil.nombres, email: identidad.correo, role: "agremiado" };
      }
    },
    intentos: {
      crear: async () => true, cancelar: async () => true, limitar: async () => 0,
      leer: async () => registro && ahora < venceEn ? { valor: valor(), datos: registro, venceEn } : null,
      valor: (referencia, datos) => JSON.stringify(datos),
      cambiar: async (referencia, anterior, nuevo, vencimiento) => {
        if (!registro || valor() !== anterior || ahora >= venceEn) return false;
        registro = nuevo;
        if (vencimiento !== undefined) venceEn = vencimiento;
        else if (nuevo?.fase === "finalizando") venceEn = ahora + 60_000;
        return true;
      }
    }
  });
  const ref = { intento: "fixture", navegador: "fixture" };
  const entrada = { dni: "00005702", nombres: "Fixture", apellidos: "Local", celular: "987654321", aceptaPrivacidad: true as const, aceptaTerminos: true as const };
  await assert.rejects(google.registrar(ref, { ...entrada, revisionLegal: revisionAnterior }, "local"), { code: "VERSION_LEGAL_CAMBIO" });
  assert.equal(venceEn, 600_000);
  ahora = 90_000; // Leer textos nuevos puede tardar más que la reserva de finalización.
  const resultado = await google.registrar(ref, { ...entrada, revisionLegal: revisionActual }, "local");
  assert.equal(resultado.paso, "sesion");
  assert.equal(registro, null);
});
