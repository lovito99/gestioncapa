import { z } from 'zod';

export const entrega = z.strictObject({ contenidoBase64: z.string() });
export const calificacion = z.strictObject({
  nota: z.number().min(0).max(20).multipleOf(0.01),
  comentario: z.string().trim().min(1).max(2000).refine(texto => !texto.includes('\0')),
});
