import { api } from '@/lib/api'

/** Figma 14/12 · Asistencia de la sesión: registro automático o manual, correcciones y descargas. */
export type EstadoSesion = 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADA'
export type ModoRegistro = 'AUTOMATICA' | 'MANUAL'
export type MedioRegistro = 'SALA_VIRTUAL' | 'QR' | 'MANUAL' | 'PERMISO_PREVIO' | 'JUSTIFICACION_POSTERIOR'
export type TipoJustificacion = 'PERMISO_PREVIO' | 'JUSTIFICACION_POSTERIOR'
export type FormatoDescarga = 'pdf' | 'xlsx'
export type FiltroSesiones = 'TODAS' | 'MANUAL' | 'CORREGIDAS'

export type RegistroSesion = {
  participante: { id: string; nombre: string }
  estado: EstadoSesion
  corregida: boolean
  registrado: boolean
  tieneEvidencia: boolean
  sinEvidencia: boolean
  medio: MedioRegistro | null
  /** Conexión a la sala virtual; `null` si no ingresó */
  conexion: { entrada: string; salida: string | null } | null
}
export type AsistenciaSesion = {
  modo: ModoRegistro
  puedeEditar: boolean
  requiereMotivo: boolean
  /** Por qué no se puede editar (plazo vencido o constancias emitidas) */
  motivoBloqueo: string | null
  registros: RegistroSesion[]
}
export type CambioAsistencia = {
  estado: EstadoSesion
  motivo: string
  confirmarSinEvidencia?: boolean
  tipoJustificacion?: TipoJustificacion
  sustento?: { archivo: string; contenidoBase64: string }
}
export type MarcaManual = Omit<CambioAsistencia, 'motivo'> & { participanteId: string; motivo?: string }
export type EntradaHistorial = {
  sustentoId?: string | null
  fecha: string
  autor: string
  anterior: EstadoSesion | null
  nuevo: EstadoSesion
  motivo: string | null
  ip: string | null
}
export type SesionReporte = {
  claseId: string
  curso: string
  sesion: string
  modo: ModoRegistro
  presentesSinEvidencia: number
  corregidos: number
  inscritos: number
}
export type DetalleAsistenciaCurso = {
  curso: string
  porcentaje: number
  topeJustificaciones: number
  sesiones: { id: string; nombre: string; fecha: string; estado: EstadoSesion; corregida: boolean; motivo: string | null; justificacion: TipoJustificacion | null }[]
}

export const ETIQUETA_ESTADO: Record<EstadoSesion, string> = { PRESENTE: 'Presente', AUSENTE: 'Ausente', JUSTIFICADA: 'Justificada' }
export const ETIQUETA_MEDIO: Record<MedioRegistro, string> = {
  SALA_VIRTUAL: 'Sala virtual', QR: 'QR en el aula', MANUAL: 'Manual',
  PERMISO_PREVIO: 'Permiso previo', JUSTIFICACION_POSTERIOR: 'Justificación posterior',
}
/** Proporción de inscritos corregidos a partir de la cual el reporte resalta la sesión */
export const ALERTA_CORREGIDOS = 0.3

const ruta = (claseId: string) => `/clases/${encodeURIComponent(claseId)}/asistencia`
const archivo = async (url: string) => (await api.get<Blob>(url, { responseType: 'blob' })).data

export const asistenciaSesion = {
  obtener: async (claseId: string) => (await api.get<AsistenciaSesion>(`${ruta(claseId)}/sesion`)).data,
  cambiarModo: async (claseId: string, modo: ModoRegistro, motivo?: string) => (await api.put<AsistenciaSesion>(`${ruta(claseId)}/modo`, { modo, motivo })).data,
  corregir: async (claseId: string, participanteId: string, cambio: CambioAsistencia) =>
    (await api.patch<AsistenciaSesion>(`${ruta(claseId)}/registros/${encodeURIComponent(participanteId)}`, cambio)).data,
  guardarManual: async (claseId: string, registros: MarcaManual[]) =>
    (await api.put<AsistenciaSesion>(`${ruta(claseId)}/manual`, { registros })).data,
  historial: async (claseId: string, participanteId: string) =>
    (await api.get<EntradaHistorial[]>(`${ruta(claseId)}/registros/${encodeURIComponent(participanteId)}/historial`)).data,
  descargarSustento: (claseId: string, participanteId: string, cambioId: string) =>
    archivo(`${ruta(claseId)}/registros/${encodeURIComponent(participanteId)}/sustentos/${encodeURIComponent(cambioId)}`),
  descargarSesion: (claseId: string, formato: FormatoDescarga) => archivo(`${ruta(claseId)}/exportar/${formato}`),
  descargarPlanilla: (cursoId: string, formato: FormatoDescarga) =>
    archivo(`/cursos/${encodeURIComponent(cursoId)}/asistencia/planilla/${formato}`),
  reporte: async (filtro: FiltroSesiones) =>
    (await api.get<SesionReporte[]>('/admin/reportes/asistencia-sesiones', { params: { filtro } })).data,
  miDetalle: async (cursoId: string) =>
    (await api.get<DetalleAsistenciaCurso>(`/cursos/${encodeURIComponent(cursoId)}/mi-asistencia/detalle`)).data,
}
