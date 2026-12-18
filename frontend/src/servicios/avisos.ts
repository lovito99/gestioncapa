import { api } from '@/lib/api'

export const titulosAviso = {
  reserva: 'Inscripción pendiente de pago',
  inscripcion: 'Inscripción confirmada',
  pago: 'Pago confirmado',
  rechazo: 'Pago rechazado',
  conciliacion: 'Pago en conciliación',
  inscripcionClase: 'Inscripción en clase',
  sesionModificada: 'Cambio de sesión',
  grabacion: 'Grabación disponible',
  sesionCancelada: 'Sesión cancelada',
  certificado: 'Certificado disponible',
  correccion: 'Certificado corregido',
  anulacion: 'Certificado anulado',
} as const

export type Aviso = {
  id: string
  tipo: keyof typeof titulosAviso
  nombre: string
  cursoId: string | null
  claseId: string | null
  creadoEn: string
  leidoEn: string | null
}
export type PaginaAvisos = { items: Aviso[]; noLeidas: number; siguiente: string | null }

export const avisos = {
  listar: async (antesDe: string | undefined, signal: AbortSignal) =>
    (await api.get<PaginaAvisos>('/notificaciones', { params: { antesDe }, signal })).data,
  leer: async (id: string) => (await api.put<{ leidoEn: string }>(`/notificaciones/${id}/lectura`, {})).data,
}

/** Solo se navega a rutas del cliente, nunca a una URL recibida con el aviso. */
export function destinoAviso({ tipo, claseId, cursoId }: Aviso) {
  switch (tipo) {
    case 'grabacion':
      return `/cursos/${cursoId}/grabaciones`
    case 'inscripcionClase':
    case 'sesionModificada':
    case 'sesionCancelada':
      return claseId ? `/participante/clases/${claseId}` : `/cursos/${cursoId}`
    case 'reserva':
    case 'pago':
    case 'rechazo':
      return `/cursos/${cursoId}/pagar`
    case 'certificado':
    case 'correccion':
      return '/participante/certificados'
    case 'anulacion':
      return '/historial'
    default:
      return `/cursos/${cursoId}`
  }
}
