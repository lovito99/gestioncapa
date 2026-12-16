import { createHash } from "node:crypto";
import { esquemaPublicacionLegal } from "../../dto/legal/publicacionLegalDto.js";
import type { PublicacionLegal } from "../../entities/legal/legal.js";

/** La referencia debe corresponder a una aprobación real, verificada por el operador. */
export function prepararPublicacionLegal(entrada: unknown): PublicacionLegal {
  const { revision, referenciaAprobacion, terminos, privacidad } = esquemaPublicacionLegal.parse(entrada);
  const conHuella = (texto: typeof terminos) => ({ ...texto,
    huella: createHash("sha256").update(texto.contenido, "utf8").digest("hex") });
  return { revision, referenciaAprobacion, terminos: conHuella(terminos), privacidad: conHuella(privacidad) };
}
