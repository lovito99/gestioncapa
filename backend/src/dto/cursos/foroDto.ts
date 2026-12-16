import { z } from 'zod';
import { idCurso } from './cursoDto.js';

export const consultaForo = z.object({
  antesDe: idCurso.optional(),
  limite: z.coerce.number().int().min(1).max(50).default(15),
}).strict();

export const nuevoMensaje = z.object({
  texto: z.string().trim().min(1).max(2000).refine(texto => !texto.includes('\0')),
  preguntaId: idCurso.optional(),
}).strict();

export type ConsultaForo = z.infer<typeof consultaForo>;
export type NuevoMensaje = z.infer<typeof nuevoMensaje>;
