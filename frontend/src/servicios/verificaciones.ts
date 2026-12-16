import { api } from '@/lib/api'

/** HU-33 · Inscripciones que quedaron «pendientes de verificación» porque el padrón no respondió. */
export type Verificacion = {
  id: string
  agremiado: { id: string; nombre: string; dniEnmascarado: string }
  curso: { id: string; titulo: string }
  verificadoEn: string
}

export const verificaciones = {
  pendientes: async () => (await api.get<Verificacion[]>('/verificaciones')).data,
  reintentar: async (id: string) => (await api.post<{ resuelta: boolean }>(`/verificaciones/${encodeURIComponent(id)}/reintentar`)).data,
  resolver: async (id: string, resultado: 'HABILITADO' | 'NO_HABILITADO') => { await api.post(`/verificaciones/${encodeURIComponent(id)}/resolver`, { resultado }) },
}
