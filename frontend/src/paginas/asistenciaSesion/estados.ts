import type { OpcionSegmento } from '@/components/ui/Segmentado'
import type { EstadoSesion } from '@/servicios/asistenciaSesion'

export const TONO_ESTADO = { PRESENTE: 'exito', AUSENTE: 'peligro', JUSTIFICADA: 'advertencia' } as const

export const OPCIONES_ESTADO: OpcionSegmento<EstadoSesion>[] = [
  { valor: 'PRESENTE', texto: 'Presente', activa: 'bg-success-soft text-success' },
  { valor: 'AUSENTE', texto: 'Ausente', activa: 'bg-danger-soft text-danger' },
  { valor: 'JUSTIFICADA', texto: 'Justificada', activa: 'bg-warning-soft text-warning' },
]
