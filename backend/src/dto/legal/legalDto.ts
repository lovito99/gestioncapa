import { z } from "zod";

export const revisionLegal = z.uuidv4().transform(valor => valor.toLowerCase());
export const esquemaConsentimiento = z.strictObject({
  revisionLegal,
  aceptaTerminos: z.literal(true, "Debes aceptar los términos y condiciones."),
  aceptaPrivacidad: z.literal(true, "Debes aceptar el tratamiento de datos personales.")
});
