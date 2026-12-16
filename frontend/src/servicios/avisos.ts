import { api } from '@/lib/api'

/** HU-31 · Avisos dentro de la plataforma. `ruta` es la pantalla del frontend que abre el aviso. */
export type AvisoPlataforma = {
  id: string
  tipo: 'INSCRIPCION' | 'PAGO' | 'SESION' | 'CERTIFICADO'
  titulo: string
  detalle: string
  ruta: string
  creadoEn: string
  leido: boolean
}
export type BandejaAvisos = { items: AvisoPlataforma[]; sinLeer: number }

export const avisos = {
  listar: async () => (await api.get<BandejaAvisos>('/avisos')).data,
  leer: async (id: string) => { await api.post(`/avisos/${encodeURIComponent(id)}/leer`) },
}
