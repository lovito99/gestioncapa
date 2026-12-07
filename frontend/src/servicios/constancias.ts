import { api } from '@/lib/api'
import type { CertificadoPublico } from './certificados'

/** HU-61 · Consulta pública. Va por POST para que el DNI no quede en direcciones ni registros. */
export type ConsultaConstancias = { dni: string; primerApellido: string }
export type ResultadoConstancias = {
  nombre: string
  dniEnmascarado: string
  constancias: Pick<CertificadoPublico, 'codigo' | 'curso' | 'horasLectivas' | 'emitidoEn' | 'estado'>[]
}

export const constancias = {
  consultar: async (entrada: ConsultaConstancias) =>
    (await api.post<ResultadoConstancias>('/publico/constancias/consulta', entrada)).data,
}
