import type { DetalleCurso } from '@/servicios/cursos'
import { hora12 } from './formato'

export const perdioElCupo = (curso: DetalleCurso) => !curso.inscrito && !!curso.plazoPago?.cerrado && !!curso.plazoPago.cupoLiberado

/** HU-60. El Perú no cambia de horario: la hora de Lima siempre es UTC−5. */
export const aIsoLima = (fecha: string, hora: string) => `${fecha}T${hora}:00-05:00`

/** Fecha-hora ISO → valores para los campos de fecha y hora, en hora de Lima. */
export function deIsoLima(iso: string) {
  const lima = new Date(Date.parse(iso) - 5 * 3600000).toISOString()
  return { fecha: lima.slice(0, 10), hora: lima.slice(11, 16) }
}

/** `2026-11-16T12:00:00Z` → `16/11/2026 a las 7:00 a. m.` */
export function textoLimite(iso: string) {
  const { fecha, hora } = deIsoLima(iso)
  return `${fecha.split('-').reverse().join('/')} a las ${hora12(hora)}`
}

/** Sugerencia del diseño: dos horas antes de la primera sesión programada. */
export function limiteSugerido(sesiones: { fecha: string; horaInicio: string; estado: string }[]) {
  const primera = sesiones.filter((s) => s.estado === 'PROGRAMADA')
    .map((s) => Date.parse(aIsoLima(s.fecha, s.horaInicio))).sort((a, b) => a - b)[0]
  return primera === undefined ? null : new Date(primera - 2 * 3600000).toISOString()
}

export function limiteFuturo(limite: string) {
  return Date.parse(limite) > Date.now()
}

/** Reconsulta al vencer el plazo visible. El servidor decide si se liberó el cupo. */
export function proximaConsultaPlazo(curso?: DetalleCurso) {
  if (!curso?.plazoPago || curso.plazoPago.cerrado) return false
  const reserva = curso.miInscripcion
  const vence = reserva?.estado === 'PENDIENTE_PAGO' && !reserva.transferenciaEnRevision
    ? reserva.venceEn ?? curso.plazoPago.limite : curso.plazoPago.limite
  const faltan = Date.parse(vence) - Date.now()
  return faltan > 0 ? Math.min(faltan + 100, 2147483647) : false
}
