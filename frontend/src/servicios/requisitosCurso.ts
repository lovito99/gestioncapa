import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export type RequisitosCurso = { porcentaje: number; notaMinima: number | null; documentos: boolean; previoId: string | null
  /** Figma 14/12: cuántas justificaciones no cuentan en el porcentaje */
  justificacionesMaximas?: number }
export type RequisitoPendiente = { tipo: 'ASISTENCIA' | 'VIDEO' | 'EXAMEN' | 'DOCUMENTOS'; mensaje: string; materiales?: string[] }
type Opcion = { id: string; titulo: string }
export type ConfiguracionRequisitos = { requisitos: RequisitosCurso | null; modalidad: string; disponibles: Opcion[];
  documentos: Opcion[]; examen: { notaMinima: number } | null; fija: boolean }
type AvanceRequisitos = { previo: (Opcion & { completado: boolean }) | null; siguientes: Opcion[];
  avance: { cumple: boolean; completado: boolean; pendientes: RequisitoPendiente[] } | null }

export const requisitosCurso = {
  configuracion: async (id: string) => (await api.get<ConfiguracionRequisitos>(`/cursos/${id}/requisitos/configuracion`)).data,
  guardar: async (id: string, datos: RequisitosCurso) => (await api.put<RequisitosCurso>(`/cursos/${id}/requisitos/configuracion`, datos)).data,
}

export function useAvanceRequisitos(id: string, usuarioId: string) {
  return useQuery({ queryKey: ['requisitosCurso', id, usuarioId], enabled: Boolean(usuarioId),
    queryFn: async () => (await api.get<AvanceRequisitos>(`/cursos/${id}/requisitos`)).data, retry: false })
}
