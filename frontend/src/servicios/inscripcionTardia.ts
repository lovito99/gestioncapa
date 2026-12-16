import { api } from '@/lib/api'

/** Figma 14/12 · Inscripción tardía que registra el instructor con un motivo. */
export type ColegiadoEncontrado = { id: string; nombre: string; dniParcial: string; habilitado: boolean | null }

const ruta = (cursoId: string) => `/cursos/${encodeURIComponent(cursoId)}/inscripcion-tardia`

export const inscripcionTardia = {
  buscar: async (cursoId: string, dni: string) => (await api.get<ColegiadoEncontrado>(ruta(cursoId), { params: { dni } })).data,
  inscribir: async (cursoId: string, agremiadoId: string, motivo: string) =>
    (await api.post<{ estado: 'EN_CURSO' | 'PENDIENTE_PAGO' }>(ruta(cursoId), { agremiadoId, motivo })).data,
}
