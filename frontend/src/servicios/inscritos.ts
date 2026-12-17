import { api } from '@/lib/api'
import type { DatosAcademicos } from '@/lib/academico'

/** HU-59 · Inscritos de un curso con sus datos académicos y el estado de su pago. */
export type PagoInscrito = 'CONFIRMADO' | 'PENDIENTE' | 'EN_REVISION' | 'NO_REQUIERE'
export type Inscrito = { id: string; nombre: string; especialidad?: string | null; gradoAcademico?: DatosAcademicos['gradoAcademico'] | null; pago: PagoInscrito }
export type InscritosCurso = { curso: { id: string; titulo: string }; inscritos: Inscrito[] }

export const inscritos = {
  delCurso: async (cursoId: string) => (await api.get<InscritosCurso>(`/cursos/${cursoId}/inscritos`)).data,
}
