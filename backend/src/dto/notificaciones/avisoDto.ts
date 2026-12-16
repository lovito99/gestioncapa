import { z } from 'zod';

const identificador = z.string().regex(/^[1-9]\d{0,17}$/, 'Identificador de aviso inválido.');
export const parametrosAviso = z.object({ id: identificador }).strict();
export const consultaAvisos = z.object({
  antesDe: identificador.optional(),
  limite: z.coerce.number().int().min(1).max(50).default(15),
}).strict();
export type ConsultaAvisos = z.infer<typeof consultaAvisos>;
