import { api } from '@/lib/api'
import { guardarDescarga } from './historial'

/** HU-46 · Programas de especialización con certificado propio. */
export type CriterioPrograma = 'HORAS' | 'TODOS'
export type Programa = {
  id: string
  nombre: string
  horasMinimas: number
  criterio: CriterioPrograma
  cursos: { id: string; titulo: string; horas: number; aprobado: boolean }[]
  /** Del agremiado que consulta; para el administrador llega en cero. */
  horasAprobadas: number
  certificadoDisponible: boolean
  certificadosEmitidos: number
  /** Del agremiado, cuando ya completó el programa */
  certificado?: { codigo: string; completadoEn: string } | null
}
export type ProgramaEntrada = { nombre: string; horasMinimas: number; cursoIds: string[]; criterio?: CriterioPrograma }
export type AvanceColegiado = { agremiado: { id: string; nombre: string }; horasAprobadas: number; completado: boolean }

const ruta = (id: string) => `/programas/${encodeURIComponent(id)}`

export const programas = {
  listar: async () => (await api.get<Programa[]>('/programas')).data,
  guardar: async (id: string | null, entrada: ProgramaEntrada) =>
    (id ? await api.put<Programa>(ruta(id), entrada) : await api.post<Programa>('/programas', entrada)).data,
  avance: async (id: string) => (await api.get<AvanceColegiado[]>(`${ruta(id)}/avance`)).data,
  descargar: async (id: string) => {
    const { data } = await api.get<Blob>(`${ruta(id)}/certificado`, { responseType: 'blob' })
    guardarDescarga(data, `certificado-programa-${id}.pdf`)
  },
}
