import { z } from "zod";
import { revisionLegal } from "./legalDto.js";

const texto = z.strictObject({
  version: z.string().trim().min(1).max(80), titulo: z.string().trim().min(1).max(200),
  contenido: z.string().refine(valor => valor.trim().length > 0, "El texto no puede estar vacío.").refine(valor => Buffer.byteLength(valor, "utf8") <= 200_000,
    "El texto excede 200.000 bytes; no se trunca contenido aprobado.")
    .refine(valor => !/\[CPPP:|BORRADOR GENERADO|borrador-hu57-/i.test(valor), "Completa y aprueba el texto antes de publicarlo.")
});
export const esquemaPublicacionLegal = z.strictObject({
  revision: revisionLegal, estado: z.literal("APROBADO"),
  referenciaAprobacion: z.string().trim().min(1).max(500), terminos: texto, privacidad: texto
});
