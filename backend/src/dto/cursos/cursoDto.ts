import { modalidadesCurso } from '../../entities/cursos/modalidad.js';
import { variantesPortada, type VariantePortada } from '../../entities/cursos/portada.js';
import { z } from 'zod';
import { limitePago, camposCobro, validarCoherenciaCobro, validarPrecioGeneral } from './cobroDto.js';

const titulo = z.string({ error: 'Ingresa un título.' }).trim().min(1, 'Ingresa un título.').max(160, 'Usa como máximo 160 caracteres.');
export const idCurso = z.string({ error: 'Selecciona un identificador válido.' }).regex(/^[1-9]\d{0,14}$/, 'Identificador no válido.');
export const consultaVerificaciones = z.object({ desde: idCurso.optional() }).strict();
export const parametrosPortada = z.object({
  id: idCurso,
  version: z.string().regex(/^[0-9a-f]{64}$/),
  variante: z.enum(Object.keys(variantesPortada) as VariantePortada[])
});
const fechaCurso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa una fecha válida.').refine(valor => {
  const fecha = new Date(`${valor}T00:00:00Z`);
  return valor.slice(0, 4) !== '0000' && Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}, 'Usa una fecha válida.').nullable().default(null);
const nombre = z.string().trim().min(1, 'Indica un nombre.').max(80).refine(valor => !valor.includes('\0'));
const etiqueta = nombre.refine(valor => valor.toLowerCase() !== 'gratuito', 'Gratuito se asigna automáticamente según el costo.');
const etiquetas = z.array(etiqueta).refine(lista => new Set(lista).size === lista.length, 'No repitas etiquetas.');
export const nuevaCategoria = z.object({ nombre }).strict();
export const nuevaEtiqueta = z.object({ nombre: etiqueta }).strict();
export const clasificacionCurso = z.object({ categoria: nombre, etiquetas }).strict();

export const editarCierre = z.strictObject({
  cierreInscripciones: z.iso.datetime({ offset: true }).nullable(),
});
export const buscarPorDni = z.strictObject({ dni: z.string().regex(/^\d{8}$/, 'Ingresa los 8 dígitos del DNI.') });
export const inscripcionTardia = z.strictObject({
  agremiadoId: idCurso,
  motivo: z.string().trim().min(1, 'Escribe el motivo.').max(500).refine(valor => !valor.includes('\0')),
});
export const justificarFalta = inscripcionTardia.extend({ claseId: idCurso });

export const esquemaCurso = z.object({
  cierreInscripciones: editarCierre.shape.cierreInscripciones.optional(),
  limitePago: limitePago.nullable().optional(),
  portada: z.unknown().optional(),
  modalidadCobro: camposCobro.modalidadCobro.nullable().default(null),
  precioGeneral: camposCobro.precioGeneral,
  plazoPagoMinutos: camposCobro.plazoPagoMinutos,
  titulo,
  descripcion: z.string({ error: 'Ingresa una descripción válida.' }).trim().max(5000, 'Usa como máximo 5000 caracteres.').default(''),
  instructorId: idCurso,
  categoria: nombre.default('General'),
  etiquetas: etiquetas.optional(),
  fechaInicio: fechaCurso,
  fechaFin: fechaCurso,
  horasLectivas: z.number({ error: 'Indica las horas lectivas.' }).positive('Las horas lectivas deben ser mayores que cero.').max(10000, 'El máximo es 10000 horas.'),
  modalidad: z.enum(modalidadesCurso, { error: 'Selecciona una modalidad válida.' }),
  costo: z.number({ error: 'Indica un costo válido.' }).min(0, 'El costo no puede ser negativo.').max(9999999999.99, 'El costo supera el máximo permitido.').multipleOf(0.01, 'El costo admite hasta dos decimales.'),
  cupos: z.number({ error: 'Indica los cupos.' }).int('Los cupos deben ser enteros.').min(1, 'Indica al menos un cupo.').max(1000000, 'El máximo es 1000000 de cupos.'),
  cupoMinimo: z.int().min(1).max(1000000).nullable().default(null),
  fechaCorte: fechaCurso,
  tipoCertificado: z.enum(['PARTICIPACION', 'APROBACION'], { error: 'Selecciona el tipo de certificado.' }),
  notaMinima: z.number({ error: 'Indica una nota entre 0 y 20.' }).min(0, 'La nota mínima debe estar entre 0 y 20.').max(20, 'La nota mínima debe estar entre 0 y 20.').default(14),
  modulos: z.array(z.object({ titulo }).strict()).min(1, 'Agrega al menos un módulo.').max(100, 'El máximo es 100 módulos.'),
}).strict().superRefine((datos, contexto) => {
  if (datos.limitePago && (datos.modalidad === 'GRABADO' || datos.modalidadCobro !== 'PREVIO')) {
    contexto.addIssue({ code: 'custom', path: ['limitePago'], message: 'El límite solo corresponde al pago previo de cursos con sesiones.' });
  }
  if (datos.cupoMinimo !== null && (datos.cupoMinimo > datos.cupos || datos.modalidad === 'GRABADO')) {
    contexto.addIssue({ code: 'custom', path: ['cupoMinimo'], message: 'En cursos con sesiones, el mínimo no puede superar los cupos.' });
  }
  if (datos.fechaCorte && (datos.cupoMinimo === null || (datos.fechaInicio && datos.fechaCorte >= datos.fechaInicio))) {
    contexto.addIssue({ code: 'custom', path: ['fechaCorte'], message: 'Indica el cupo mínimo y fija un corte anterior al inicio.' });
  }
  if (datos.modalidadCobro !== null) validarCoherenciaCobro({ ...datos, modalidadCobro: datos.modalidadCobro }, contexto);
  else {
    validarPrecioGeneral(datos, contexto);
    if (datos.plazoPagoMinutos !== null) contexto.addIssue({ code: 'custom', path: ['modalidadCobro'], message: 'Selecciona la modalidad de cobro.' });
  }
}).refine(datos => (datos.fechaInicio === null && datos.fechaFin === null) ||
  (!!datos.fechaInicio && !!datos.fechaFin && datos.fechaFin >= datos.fechaInicio),
  { path: ['fechaFin'], message: 'Indica ambas fechas; la final no puede ser anterior al inicio.' });
export type DatosCurso = z.infer<typeof esquemaCurso>;

const urlSegura = z.string().max(2048).url('Ingresa una URL válida.').refine(valor => {
  try { const url = new URL(valor); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
}, 'Usa una URL HTTPS sin credenciales.');
export const contenidoPdf = z.string().max(6990508, 'El PDF no puede superar 5 MB.').regex(/^[A-Za-z0-9+/]*={0,2}$/, 'El archivo no es válido.').refine(valor => {
  if (valor.length > 6990508 || valor.length % 4 !== 0) return false;
  const archivo = Buffer.from(valor, 'base64');
  return archivo.toString('base64') === valor && archivo.length >= 5 && archivo.length <= 5242880 && archivo.subarray(0, 5).toString() === '%PDF-';
}, 'Selecciona un PDF válido de hasta 5 MB.');
export const esquemaMaterial = z.discriminatedUnion('tipo', [
  z.object({ titulo, tipo: z.literal('PDF'), contenidoBase64: contenidoPdf }).strict(),
  z.object({ titulo, tipo: z.literal('ENLACE'), url: urlSegura }).strict(),
  z.object({ titulo, tipo: z.literal('VIDEO'), url: urlSegura }).strict(),
]);
export type DatosMaterial = z.infer<typeof esquemaMaterial>;

export const esquemaConsultaCatalogo = z.object({
  buscar: z.string().trim().max(160, 'Usa como máximo 160 caracteres para buscar.').default(''),
  modalidad: z.enum(modalidadesCurso, { error: 'Selecciona una modalidad válida.' }).optional(),
  categoria: z.string().trim().min(1).max(80, 'Usa como máximo 80 caracteres en la categoría.').optional(),
  etiqueta: nombre.optional(),
  cobro: camposCobro.modalidadCobro.optional(),
  pagina: z.coerce.number().int().min(1, 'La página debe ser mayor que cero.').max(100000).default(1),
  tamanoPagina: z.coerce.number().int().min(1).max(50, 'El máximo es 50 cursos por página.').default(6),
}).strict();
export type ConsultaCatalogo = z.infer<typeof esquemaConsultaCatalogo>;
