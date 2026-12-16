import { api } from '@/lib/api'

/** HU-45 · Trabajo final del curso: entrega del colegiado y calificación del instructor. */
export type Entrega = {
  id: string
  agremiado: { id: string; nombre: string }
  archivo: string
  entregadoEn: string
  calificacion: { nota: number; comentario: string } | null
}
export type Trabajo = {
  consigna: { descripcion: string; obligatorio: boolean; limite: string } | null
  /** Solo para el agremiado. */
  miEntrega: Entrega | null
  /** Solo para quien califica. */
  entregas: Entrega[]
  /** Inscritos que todavía no entregan; solo para quien califica. */
  sinEntregar?: { id: string; nombre: string }[]
}

const ruta = (cursoId: string) => `/cursos/${encodeURIComponent(cursoId)}/trabajo`

export const trabajos = {
  obtener: async (cursoId: string) => (await api.get<Trabajo>(ruta(cursoId))).data,
  definir: async (cursoId: string, consigna: NonNullable<Trabajo['consigna']>) => (await api.put<Trabajo>(ruta(cursoId), consigna)).data,
  entregar: async (cursoId: string, entrada: { archivo: string; contenidoBase64: string }) => (await api.post<Entrega>(`${ruta(cursoId)}/entregas`, entrada)).data,
  archivo: async (cursoId: string, entregaId: string) =>
    (await api.get<Blob>(`${ruta(cursoId)}/entregas/${encodeURIComponent(entregaId)}/archivo`, { responseType: 'blob' })).data,
  calificar: async (cursoId: string, entregaId: string, entrada: { nota: number; comentario: string }) =>
    (await api.put<Entrega>(`${ruta(cursoId)}/entregas/${encodeURIComponent(entregaId)}/calificacion`, entrada)).data,
}
