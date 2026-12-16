import type { OpcionPagoEnLinea } from '@/servicios/pagos'
import { soles } from '../cursos/reglasCurso'

const importe = (centimos: number) => soles(centimos / 100)

/** Figma 14/12: comisión y total del instrumento elegido, junto al resumen del pago. */
export function ImportesEnLinea({ opcion }: { opcion: OpcionPagoEnLinea }) {
  return <section aria-label="Importes del pago en línea">
    <dl className="flex flex-col gap-3 text-sm">
      <div className="flex justify-between gap-4"><dt className="text-muted">Comisión de la pasarela</dt><dd className="text-ink">{importe(opcion.comisionCentimos)}</dd></div>
      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
        <dt className="font-semibold text-ink">Total a pagar</dt>
        <dd className="font-serif text-xl font-bold text-brand">{importe(opcion.totalCentimos)}</dd>
      </div>
    </dl>
  </section>
}
