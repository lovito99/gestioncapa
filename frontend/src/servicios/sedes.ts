import { api } from '@/lib/api'

/** HU-21 · Sedes del CPPP. */
export type Sede = { id: string; nombre: string; provincia: string; direccion: string; referencia: string; activa: boolean; sesionesFuturas: number }
export type SedeEntrada = Omit<Sede, 'id' | 'sesionesFuturas'>
export type SesionDeSede = { claseId: string; cursoId: string | null; curso: string; sesion: string; fecha: string; horaInicio: string }

const ruta = (id: string) => `/sedes/${encodeURIComponent(id)}`

export const sedes = {
  listar: async () => (await api.get<Sede[]>('/sedes')).data,
  sesionesFuturas: async (id: string) => (await api.get<SesionDeSede[]>(`${ruta(id)}/sesiones-futuras`)).data,
  guardar: async (id: string | null, entrada: SedeEntrada) =>
    (id ? await api.put<Sede>(ruta(id), entrada) : await api.post<Sede>('/sedes', entrada)).data,
}
