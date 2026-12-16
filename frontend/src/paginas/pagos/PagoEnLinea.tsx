import { useId, useRef, useState } from 'react'
import { CreditCard, Lock, Smartphone } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useMutation } from '@tanstack/react-query'
import { Boton } from '@/components/ui/Boton'
import { mensajeDeError } from '@/lib/api'
import { abrirCheckout } from '@/servicios/pagoCheckout'
import { nombreInstrumento, pagos, type OpcionPagoEnLinea, type Pago } from '@/servicios/pagos'
import { soles } from '../cursos/reglasCurso'
import { opcionElegida, opcionId, operacionActiva, pagoEnVerificacion } from './opcionesEnLinea'

const esEnLinea = (operacion: Pago['operaciones'][number]) =>
  operacion.medio !== 'TRANSFERENCIA' && operacion.medio !== 'EFECTIVO'

export function EstadoIntentoEnLinea({ pago }: { pago: Pago }) {
  const ultimo = pago.operaciones.find(esEnLinea)
  if (pago.incidencias.length > 0) return <p role="status">El CPPP debe revisar la operación antes de habilitar otro pago.</p>
  if (!ultimo) return null
  if (ultimo.estado === 'RECHAZADO') return <p role="alert" className="text-danger">La pasarela rechazó el pago. Tu pago sigue pendiente.</p>
  if (ultimo.estado === 'CANCELADO') return <p role="status">La pasarela confirmó la cancelación. Tu pago sigue pendiente.</p>
  if (operacionActiva(ultimo)) return <p role="status">Tu operación está en verificación. Consulta su estado antes de realizar otro pago.</p>
  return null
}

const DETALLE = { TARJETA: { icono: CreditCard, texto: 'Visa, Mastercard o American Express' }, YAPE: { icono: Smartphone, texto: 'Paga con el código de tu app' } } as const

export function PagoEnLinea({ pago, alActualizar, seleccion, alElegir }: {
  pago: Pago; alActualizar: () => Promise<unknown>; seleccion: string; alElegir: (seleccion: string) => void
}) {
  const grupo = useId()
  const [aviso, setAviso] = useState('')
  const enCurso = useRef(false)
  const opciones = pago.opcionesEnLinea ?? []
  const opcion = opcionElegida(pago, seleccion)
  const pendiente = pagoEnVerificacion(pago)
  const recuperable = pago.incidencias.length === 0 && !pago.operaciones.some(op => !esEnLinea(op) && operacionActiva(op))
    ? pago.operaciones.find(op => esEnLinea(op) && op.estado === 'INICIADO' && op.sesionRecuperable)
    : undefined
  const iniciar = useMutation({
    mutationFn: (entrada: { opcion: OpcionPagoEnLinea } | { operacionId: string }) =>
      'opcion' in entrada
        ? pagos.iniciar(pago.id, { medio: entrada.opcion.medio, instrumento: entrada.opcion.instrumento,
          cotizacion: entrada.opcion.cotizacion, clave: crypto.randomUUID() })
        : pagos.recuperarSesion(pago.id, entrada.operacionId),
  })

  async function abrir(entrada: { opcion: OpcionPagoEnLinea } | { operacionId: string }) {
    if (enCurso.current) return
    enCurso.current = true
    setAviso('')
    try {
      const resultado = await iniciar.mutateAsync(entrada)
      if (resultado.sesion) {
        await abrirCheckout(resultado.sesion, estado => {
          if (estado === 'cerrado') setAviso('Cerraste el formulario. El pago sigue pendiente hasta verificar el resultado.')
          if (estado === 'comunicacion') setAviso('Se interrumpió la comunicación. El pago sigue pendiente de verificación.')
          void alActualizar().catch(() => setAviso('No pudimos consultar el resultado. Vuelve a consultar el estado.'))
        })
      }
      await alActualizar()
    } catch (error) {
      setAviso(mensajeDeError(error, 'No pudimos completar la operación. Consulta su estado.'))
      await alActualizar().catch(() => undefined)
    } finally {
      enCurso.current = false
    }
  }

  const variosProveedores = new Set(opciones.map(item => item.medio)).size > 1
  return <section className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-white p-4 sm:p-5" aria-label="Pago en línea">
    <EstadoIntentoEnLinea pago={pago} />
    {!pendiente && opcion && <>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Elige cómo pagar</legend>
        {opciones.map(item => {
          const activa = opcionId(item) === opcionId(opcion), { icono: Icono, texto } = DETALLE[item.instrumento]
          return <label key={opcionId(item)} className={cn('flex cursor-pointer items-start gap-3 rounded-lg p-3 has-focus-visible:outline-2 has-focus-visible:outline-brand',
            activa ? 'border-2 border-brand bg-brand-soft' : 'border border-line bg-white hover:border-brand/40')}>
            <input type="radio" name={grupo} checked={activa} onChange={() => alElegir(opcionId(item))} disabled={iniciar.isPending} className="sr-only" />
            <Icono className={cn('mt-0.5 size-5 shrink-0', activa ? 'text-brand' : 'text-muted')} aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium text-ink">{nombreInstrumento[item.instrumento]}{variosProveedores && ` · ${item.nombre}`}</span>
              <span className="text-xs text-muted">{texto}</span>
            </span>
            <span aria-hidden className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 bg-white', activa ? 'border-brand' : 'border-muted')}>
              {activa && <span className="size-2.5 rounded-full bg-brand" />}
            </span>
          </label>
        })}
      </fieldset>
      <div className="flex items-start gap-2 rounded-lg border border-brand bg-brand-soft p-3 text-sm text-ink">
        <Lock className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
        <p><span className="font-semibold text-brand">Pago seguro en la pasarela</span><br />Te llevaremos a la página segura de la pasarela. El CPPP no guarda los datos de tu tarjeta.</p>
      </div>
      <p className="text-sm text-muted">Completarás el pago en el formulario de {opcion.nombre}.</p>
      <Boton onClick={() => void abrir({ opcion })} cargando={iniciar.isPending} className="h-12">
        Pagar {soles(opcion.totalCentimos / 100)}
      </Boton>
      {pago.medios.entorno === 'sandbox' && <p className="text-sm text-muted">Modo de pruebas. No se hará ningún cargo real.</p>}
    </>}
    {!pendiente && !opcion && <p className="text-sm text-muted">El pago en línea no está disponible.</p>}
    {recuperable && <Boton variante="secundario" disabled={iniciar.isPending}
      onClick={() => void abrir({ operacionId: recuperable.id })}>
      {recuperable.medio === 'IZIPAY' ? 'Reabrir sesión de Izipay' : 'Reabrir sesión de pago'}
    </Boton>}
    {(pendiente || aviso) && <Boton variante="secundario" onClick={() => void alActualizar().catch(() => setAviso('No pudimos consultar el estado.'))}>
      Consultar estado
    </Boton>}
    {aviso && <p role="status" className="text-sm">{aviso}</p>}
  </section>
}
