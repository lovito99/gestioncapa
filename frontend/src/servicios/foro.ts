import { api } from '@/lib/api'

export type MensajeForo = {
  id: string
  sesionId: string
  autor: string
  creadoEn: string
  texto: string
  preguntaId: string | null
  pregunta: string | null
}

type PaginaForo = {
  items: MensajeForo[]
  siguiente: string | null
  puedePublicar: boolean
  puedeEliminar: boolean
}

const ruta = (id: string) => `/sesiones/${id}/foro`

export const foro = {
  consultar: async (id: string, antesDe: string | null) =>
    (await api.get<PaginaForo>(ruta(id), { params: { antesDe } })).data,
  publicar: (id: string, texto: string, preguntaId?: string) =>
    api.post<{ id: string }>(ruta(id), { texto, preguntaId }),
  eliminar: (id: string, mensajeId: string) => api.delete(`${ruta(id)}/${mensajeId}`),
}
