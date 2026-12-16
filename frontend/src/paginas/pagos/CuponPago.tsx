import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { mensajeDeError } from '@/lib/api'
import { modoDemoActivo } from '@/lib/aulaGrabadaDemo'
import { soles } from '@/paginas/cursos/reglasCurso'
import type { Pago } from '@/servicios/pagos'
import { promociones } from '@/servicios/promociones'

export function CuponPago({ pago }: { pago: Pago }) {
  const cache = useQueryClient()
  const aplicar = useMutation({
    mutationFn: (codigo: string) => promociones.aplicar(pago.id, codigo),
    onSuccess: () => Promise.all([['pago', pago.id], ['curso'], ['historial'], ['inicio']].map(queryKey => cache.invalidateQueries({ queryKey }))),
  })
  if (modoDemoActivo || !pago.exigible) return null
  if (pago.cupon && pago.descuentoCentimos) return <Alerta tipo="exito">Cupón {pago.cupon} aplicado. Ahorraste {soles(pago.descuentoCentimos / 100)}.</Alerta>
  if (pago.operaciones.length) return null
  return <form className="space-y-2" onSubmit={e => {
    e.preventDefault()
    aplicar.mutate(String(new FormData(e.currentTarget).get('codigo')))
  }}>
    <Campo etiqueta="Cupón de descuento" ayuda="Se consume un uso al aplicarlo. Un cupón por orden.">
      <Entrada name="codigo" required maxLength={40} autoComplete="off" className="uppercase" />
    </Campo>
    <Boton type="submit" variante="secundario" cargando={aplicar.isPending}>Aplicar cupón</Boton>
    {aplicar.isError && <Alerta tipo="error">{mensajeDeError(aplicar.error, 'No pudimos aplicar el cupón.')}</Alerta>}
  </form>
}
