import { z } from 'zod';
import { idCurso } from '../cursos/cursoDto.js';

const centimos = z.int().positive().max(999999999999);
export const aplicarCupon = z.object({
  codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,40}$/, 'Usa letras, números o guiones.')
}).strict();
export const nuevoCupon = aplicarCupon.extend({
  descuentoCentimos: centimos, usos: z.int().positive().max(2147483647), vence: z.iso.date()
});
export const nuevoPaquete = z.object({
  nombre: z.string().trim().min(1).max(160), precioCentimos: centimos,
  cursos: z.array(idCurso).min(2).max(100).refine(ids => new Set(ids).size === ids.length, 'Selecciona cursos diferentes.')
}).strict();
export const compraPaquete = z.object({}).strict();
