import type { OpcionPagoEnLinea, Pago } from '@/servicios/pagos'

export const operacionActiva = (operacion: Pago['operaciones'][number]) =>
  ['INICIADO', 'INCIERTO', 'DECLARADO'].includes(operacion.estado)
export const opcionId = (opcion: OpcionPagoEnLinea) => `${opcion.medio}:${opcion.instrumento}`
export const opcionElegida = (pago: Pago, seleccion: string) =>
  pago.opcionesEnLinea?.find(item => opcionId(item) === seleccion) ?? pago.opcionesEnLinea?.[0]
export const pagoEnVerificacion = (pago: Pago) => pago.operaciones.some(operacionActiva) || pago.incidencias.length > 0
