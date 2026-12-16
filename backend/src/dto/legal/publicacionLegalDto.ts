import { z } from "zod";
import { revisionLegal } from "./legalDto.js";

const sinMarcadores = z.string().refine(
  valor => !/\[CPPP:|BORRADOR GENERADO|borrador-hu57-|PENDIENTE-CPPP/i.test(valor),
  "Completa y aprueba el texto antes de publicarlo."
);
const metadato = (maximo: number) => z.string().trim().min(1).max(maximo).pipe(sinMarcadores);

const texto = z.strictObject({
  version: metadato(80),
  titulo: metadato(200),
  contenido: sinMarcadores.refine(valor => valor.trim().length > 0, "El texto no puede estar vacío.")
    .refine(valor => Buffer.byteLength(valor, "utf8") <= 200_000,
      "El texto excede 200.000 bytes; no se trunca contenido aprobado.")
});
export const esquemaPublicacionLegal = z.strictObject({
  revision: revisionLegal, estado: z.literal("APROBADO"),
  referenciaAprobacion: metadato(500), terminos: texto, privacidad: texto
});
