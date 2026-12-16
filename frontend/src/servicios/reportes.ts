import { api } from '@/lib/api'
import { guardarDescarga } from './historial'

/** `sedeId` (HU-21) solo se envía si se elige una sede. */
export type FiltrosReportes = { cursoId: string; desde: string; hasta: string; sedeId?: string }
export type FormatoReporte = 'pdf' | 'xlsx'
export type IndicadoresReporte = {
  horasDictadas: number
  certificados: number
  presentes: number
  oportunidades: number
  porcentajeAsistencia: number | null
}

export type FilaReporte = {
  usuarioId: string; nombre: string; dniEnmascarado: string | null
  /** HU-59: ausentes mientras el backend no los envíe. */
  especialidad?: string | null; gradoAcademico?: string | null
  inscritoEn: string | null; estado: string; presentes: number; sesiones: number
  nota: number | null; aprobado: boolean | null
  pagos: number; pendientes: number; importePagadoCentimos: number; certificados: number
}

type ReporteCurso = {
  curso: { id: string; titulo: string }
  pagina: number
  limite: number
  totales: {
    filas: number; inscripciones: number; aprobados: number; pagos: number
    pendientes: number; importePagadoCentimos: number; certificados: number
  }
  items: FilaReporte[]
}

const ruta = '/admin/reportes'
const fechas = (filtros: FiltrosReportes) => ({ desde: filtros.desde || undefined, hasta: filtros.hasta || undefined, sedeId: filtros.sedeId || undefined })
const paramsDe = (filtros: FiltrosReportes) => ({ ...fechas(filtros), cursoId: filtros.cursoId || undefined })

export const reportes = {
  async indicadores(filtros: FiltrosReportes, signal: AbortSignal) {
    return (await api.get<IndicadoresReporte>(`${ruta}/indicadores`, { params: paramsDe(filtros), signal })).data
  },
  async curso(filtros: FiltrosReportes, pagina: number, signal: AbortSignal) {
    return (await api.get<ReporteCurso>(`${ruta}/cursos/${filtros.cursoId}`, { params: { ...fechas(filtros), pagina }, signal })).data
  },
  async exportar(filtros: FiltrosReportes, formato: FormatoReporte) {
    const { data } = await api.get<Blob>(`${ruta}/exportar/${formato}`, {
      params: paramsDe(filtros),
      responseType: 'blob',
    })
    const nombre = filtros.cursoId ? `reporte-curso-${filtros.cursoId}` : 'reporte-indicadores'
    guardarDescarga(data, `${nombre}.${formato}`)
  },
}
