import { idCurso } from '../cursos/cursoDto.js';
import { z } from 'zod';
import { textoObligatorio } from '../../shared/validacion.js';

export const consultaConstancias = z.strictObject({
  dni: z.string({ error: 'Ingresa el DNI.' }).regex(/^\d{8}$/, 'El DNI debe tener 8 números.'),
  primerApellido: textoObligatorio('Escribe tu primer apellido.').pipe(z.string().max(60, 'Ingresa hasta 60 caracteres.'))
});

export const motivoCertificado = textoObligatorio('Ingresa el motivo.').pipe(z.string().max(1000, 'El motivo debe tener como máximo 1000 caracteres.'));
export const cierreEntrada = z.object({ excepciones: z.array(z.object({ agremiadoId: z.string().regex(/^[1-9]\d{0,14}$/), motivo: motivoCertificado }).strict()).max(500).default([]) }).strict();
const agremiadoId = z.string().regex(/^[1-9]\d{0,14}$/, 'Selecciona un colegiado válido.');
export const evaluacionInscripcionEntrada = z.object({ agremiadoId }).strict();
export const excepcionEntrada = evaluacionInscripcionEntrada.extend({ motivo: motivoCertificado });
export const anulacionEntrada = z.object({ motivo: motivoCertificado }).strict();
export const correccionEntrada = z.object({ motivo: motivoCertificado, nombre: textoObligatorio('Ingresa el nombre corregido.').pipe(z.string().max(161, 'El nombre debe tener como máximo 161 caracteres.')) }).strict();

/** Código público sin espacios y en mayúsculas, como se imprime en la constancia. */
export const formatoCodigoCertificado = z.string().regex(/^[A-Z0-9-]{4,100}$/);
export const codigoCertificado = z.string().transform(codigo => codigo.trim().toUpperCase().replace(/\s+/g, ''))
  .pipe(formatoCodigoCertificado);

export const programaEntrada = z.object({
  nombre: textoObligatorio('Ingresa el nombre del programa.').pipe(z.string().max(160)),
  horasMinimas: z.number().positive('Indica un mínimo de horas mayor que cero.'),
  cursos: z.array(idCurso).min(2, 'Selecciona al menos dos cursos.').max(100)
    .refine(ids => new Set(ids).size === ids.length, 'Selecciona cursos distintos.')
}).strict();
