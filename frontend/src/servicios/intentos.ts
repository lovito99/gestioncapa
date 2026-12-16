import { api } from '@/lib/api'

/** HU-30 · Colegiados que agotaron sus intentos y los intentos adicionales ya concedidos. */
export type IntentoConcedido = { por: string; en: string; motivo: string }
export type SinIntentos = {
  evaluacionId: string
  evaluacion: string
  agremiado: { id: string; nombre: string }
  intentosUsados: number
  intentosRestantes: number
  mejorNota: number | null
  /** Intentos que permite la evaluación */
  maximo: number
  aprobado: boolean
  concedidos: IntentoConcedido[]
}

const ruta = (cursoId: string) => `/cursos/${encodeURIComponent(cursoId)}/intentos-adicionales`

export const intentos = {
  listar: async (cursoId: string) => (await api.get<SinIntentos[]>(ruta(cursoId))).data,
  conceder: async (cursoId: string, entrada: { evaluacionId: string; agremiadoId: string; motivo: string }) =>
    (await api.post<SinIntentos>(ruta(cursoId), entrada)).data,
}
