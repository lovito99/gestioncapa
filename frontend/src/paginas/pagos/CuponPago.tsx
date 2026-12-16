import { type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { mensajeDeError } from '@/lib/api'
import { soles } from '@/paginas/cursos/reglasCurso'
import { cupones } from '@/servicios/cupones'

const centimos = (valor: number) => soles(valor / 100)

/** HU-48 · Figma 14/12: resumen del pago con cupón. El importe lo recalcula el backend. */
export function CuponPago({ pagoId, importeCentimos, alAplicar, children }: { pagoId: string; importeCentimos: number; alAplicar: () => void; children?: ReactNode }) {
  const aplicar = useMutation({ mutationFn: (codigo: string) => cupones.aplicar(pagoId, codigo), onSuccess: alAplicar })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    aplicar.mutate(String(new FormData(evento.currentTarget).get('codigo')).trim())
  }
  const aplicado = aplicar.data
  const fila = 'flex items-center justify-between gap-3'

  return <section aria-labelledby="resumen-cupon" className="flex w-full max-w-140 flex-col gap-4 rounded-xl border border-line bg-white p-4 sm:p-5">
    <h2 id="resumen-cupon" className="font-serif text-xl font-bold text-ink">Resumen del pago</h2>
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <Campo etiqueta="Cupón de descuento"><Entrada name="codigo" required maxLength={20} autoComplete="off" /></Campo>
      <Boton type="submit" variante="secundario" className="self-end max-sm:self-stretch" cargando={aplicar.isPending} disabled={aplicar.isSuccess}>Aplicar cupón</Boton>
    </form>
    {aplicar.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(aplicar.error, 'No pudimos aplicar el cupón.')}</p>}
    {aplicado && <p role="status" className="text-sm text-success">Cupón {aplicado.codigo} aplicado: {centimos(aplicado.descuentoCentimos)} de descuento.</p>}
    <dl className="flex flex-col gap-3 text-sm text-ink">
      <div className={fila}><dt>Precio</dt><dd>{centimos(aplicado?.precioCentimos ?? importeCentimos)}</dd></div>
      {aplicado && <div className={fila}><dt>Descuento</dt><dd>− {centimos(aplicado.descuentoCentimos)}</dd></div>}
      <div className={`${fila} font-semibold`}><dt>Total a pagar</dt><dd>{centimos(aplicado?.totalCentimos ?? importeCentimos)}</dd></div>
    </dl>
    {children}
  </section>
}
