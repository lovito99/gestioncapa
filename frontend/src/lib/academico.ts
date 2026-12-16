import { z } from 'zod'

/** HU-59: grados que ofrece el formulario. La lista definitiva la confirma el CPPP. */
export const GRADOS = [
  { valor: 'BACHILLER', texto: 'Bachiller' },
  { valor: 'LICENCIATURA', texto: 'Licenciado(a)' },
  { valor: 'MAESTRIA', texto: 'Magíster' },
  { valor: 'DOCTORADO', texto: 'Doctor(a)' },
] as const

export type GradoAcademico = (typeof GRADOS)[number]['valor']

export const textoGrado = (grado: string | null | undefined) => GRADOS.find(g => g.valor === grado)?.texto ?? null

export const camposAcademicos = {
  gradoAcademico: z.enum(GRADOS.map(g => g.valor) as [GradoAcademico, ...GradoAcademico[]], 'Elige tu grado académico.'),
  especialidad: z.string({ error: 'Ingresa tu especialidad.' }).trim().min(1, 'Ingresa tu especialidad.').max(100, 'La especialidad debe tener como máximo 100 caracteres.'),
  tieneTitulo: z.boolean(),
  numeroTitulo: z.string().trim().max(30, 'El número de título debe tener como máximo 30 caracteres.').optional(),
}

/** Con título profesional, su número es obligatorio. */
export function exigirNumeroTitulo(datos: { tieneTitulo?: boolean; numeroTitulo?: string }, contexto: z.RefinementCtx) {
  if (datos.tieneTitulo && !datos.numeroTitulo?.trim())
    contexto.addIssue({ code: 'custom', path: ['numeroTitulo'], message: 'Ingresa el número de tu título.' })
}

export const esquemaAcademico = z.strictObject(camposAcademicos).superRefine(exigirNumeroTitulo)
export type DatosAcademicos = z.infer<typeof esquemaAcademico>

/** Sin título no se envía el número que haya quedado escrito. */
export function sinNumeroSobrante<T extends { tieneTitulo?: boolean; numeroTitulo?: string }>(datos: T): T {
  if (datos.tieneTitulo) return datos
  const resto = { ...datos }
  delete resto.numeroTitulo
  return resto
}
