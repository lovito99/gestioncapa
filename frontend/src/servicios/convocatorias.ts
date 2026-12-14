import { api } from '@/lib/api'

export type EstadoConvocatoria = 'PENDIENTE' | 'CONFIRMADA' | 'POSTERGADA' | 'CANCELADA'
type CursoBreve = { id: string; titulo: string }
export type Convocatoria = CursoBreve & {
  estado: string; modalidad: string; cupos: number; cupoMinimo: number | null; fechaCorte: string | null;
  corteSugerido: string | null; corteEfectivo: string | null; confirmados: number; versionConvocatoria: number;
  estadoConvocatoria: EstadoConvocatoria; alerta: boolean; motivo: string | null; primeraSesion: string | null; iniciada: boolean;
}
export type SolicitudCancelacion = { opcion: 'TRASLADO' | 'DEVOLUCION'; estado: 'PENDIENTE' | 'ATENDIDA' | 'RECHAZADA'; destino: string | null; resolucion: string | null }
export type PagoCancelado = { id: string; concepto: 'CURSO' | 'CONSTANCIA'; importeCentimos: number; solicitud: SolicitudCancelacion | null }
type MiConvocatoria = Pick<Convocatoria, 'estadoConvocatoria' | 'motivo'> & { pagos: PagoCancelado[]; destinos: CursoBreve[] }
type SolicitudAdmin = SolicitudCancelacion & { pagoId: string; agremiado: string; curso: string; importeCentimos: number }
type Bandeja = { avisos: (CursoBreve & { cupoMinimo: number })[]; solicitudes: SolicitudAdmin[] }
type Decision = { decision: 'CONFIRMADA'; version: number } | { decision: 'POSTERGADA' | 'CANCELADA'; motivo: string; version: number }
export type OpcionCancelacion = { opcion: 'DEVOLUCION' } | { opcion: 'TRASLADO'; destinoId: string }
export type ResolucionCancelacion = { estado: 'ATENDIDA' | 'RECHAZADA'; resolucion: string }

const ruta = (id: string) => `/admin/cursos/${id}/convocatoria`
export const convocatorias = {
  obtener: async (id: string) => (await api.get<Convocatoria>(ruta(id))).data,
  guardar: async (id: string, datos: { cupoMinimo: number | null; fechaCorte: string | null; version: number }) => (await api.put<Convocatoria>(ruta(id), datos)).data,
  decidir: async (id: string, datos: Decision) => (await api.post<Convocatoria>(`${ruta(id)}/decidir`, datos)).data,
  bandeja: async () => (await api.get<Bandeja>('/admin/convocatorias')).data,
  participante: async (id: string) => (await api.get<MiConvocatoria>(`/cursos/${id}/mi-convocatoria`)).data,
  elegir: async (id: string, datos: OpcionCancelacion) => (await api.post(`/pagos/${id}/opcion-cancelacion`, datos)).data,
  resolver: async (id: string, datos: ResolucionCancelacion) => (await api.patch(`/admin/pagos/${id}/opcion-cancelacion`, datos)).data,
}
