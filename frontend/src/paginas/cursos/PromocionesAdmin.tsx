import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta } from '@/lib/formato'
import type { Curso } from '@/servicios/cursos'
import { promociones } from '@/servicios/promociones'
import { soles } from './reglasCurso'

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const centimos = (datos: FormData, campo: string) => Math.round(Number(datos.get(campo)) * 100)

export function PromocionesAdmin({ cursos }: { cursos: Curso[] }) {
  const [abierto, abrir] = useState(false)
  return <details className="rounded-xl border border-line bg-white p-4 text-sm wrap-anywhere" onToggle={e => abrir(e.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold text-brand">Cupones y paquetes</summary>
    {abierto && <div className="mt-4 grid gap-6 md:grid-cols-2">
      <Cupones />
      <Paquetes cursos={cursos.filter(c => c.estado === 'PUBLICADO' && c.modalidadCobro === 'PREVIO'
        && c.estadoConvocatoria !== 'CANCELADA' && c.estadoConvocatoria !== 'POSTERGADA')} />
    </div>}
  </details>
}

function Cupones() {
  const lista = useQuery({ queryKey: ['cupones'], queryFn: promociones.cupones })
  const alta = useMutation({ mutationFn: promociones.crearCupon, onSuccess: () => lista.refetch() })
  return <section className="min-w-0 space-y-3">
    <h2 className="font-semibold">Cupones de descuento</h2>
    <form className="space-y-3" onSubmit={e => {
      e.preventDefault()
      const formulario = e.currentTarget
      const datos = new FormData(formulario)
      alta.mutate({ codigo: String(datos.get('codigo')), usos: Number(datos.get('usos')),
        descuentoCentimos: centimos(datos, 'descuento'), vence: String(datos.get('vence')) }, { onSuccess: () => formulario.reset() })
    }}>
      <Campo etiqueta="Código del cupón" ayuda="Usa letras, números o guiones.">
        <Entrada name="codigo" required maxLength={40} pattern="[A-Za-z0-9\-]+" className="uppercase" />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Descuento (S/)"><Entrada name="descuento" type="number" min="0.01" step="0.01" required /></Campo>
        <Campo etiqueta="Usos disponibles"><Entrada name="usos" type="number" min="1" required /></Campo>
      </div>
      <Campo etiqueta="Válido hasta" ayuda="Incluye todo el día en hora de Lima."><Entrada name="vence" type="date" min={hoy()} required /></Campo>
      <Boton type="submit" cargando={alta.isPending}>Crear cupón</Boton>
      {alta.isError && <Alerta tipo="error">{mensajeDeError(alta.error, 'No pudimos crear el cupón.')}</Alerta>}
    </form>
    {lista.isError && <ErrorCarga mensaje="No pudimos consultar los cupones." onReintentar={lista.refetch} />}
    <ul className="max-h-60 divide-y divide-line overflow-auto">{lista.data?.map(c => <li key={c.codigo} className="py-2">
      <strong>{c.codigo}</strong> · {soles(c.descuentoCentimos / 100)}
      <p className="text-muted">{c.vence < hoy() ? 'Vencido' : c.disponibles ? `Usos restantes: ${c.disponibles}` : 'Agotado'} · {fechaCompleta(c.vence)}</p>
    </li>)}</ul>
  </section>
}

function Paquetes({ cursos }: { cursos: Curso[] }) {
  const cache = useQueryClient()
  const lista = useQuery({ queryKey: ['paquetes'], queryFn: promociones.paquetes })
  const alta = useMutation({ mutationFn: promociones.crearPaquete, onSuccess: () => cache.invalidateQueries({ queryKey: ['paquetes'] }) })
  const [cantidad, cambiarCantidad] = useState(0)
  return <section className="min-w-0 space-y-3">
    <h2 className="font-semibold">Paquetes de cursos</h2>
    {cursos.length < 2 ? <p>Publica al menos dos cursos de pago previo para armar un paquete.</p> :
      <form className="space-y-3" onSubmit={e => {
        e.preventDefault()
        const formulario = e.currentTarget
        const datos = new FormData(formulario)
        alta.mutate({ nombre: String(datos.get('nombre')), precioCentimos: centimos(datos, 'precio'), cursos: datos.getAll('curso').map(String) },
          { onSuccess: () => { formulario.reset(); cambiarCantidad(0) } })
      }}>
        <Campo etiqueta="Nombre del paquete"><Entrada name="nombre" required maxLength={160} /></Campo>
        <Campo etiqueta="Precio del paquete (S/)"><Entrada name="precio" type="number" min="0.01" step="0.01" required /></Campo>
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">Cursos de pago previo (elige de 2 a 100)</legend>
          <div className="max-h-44 divide-y divide-line overflow-auto rounded-lg border border-line">
            {cursos.map(c => <label key={c.id} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-surface-2">
              <input type="checkbox" name="curso" value={c.id} className="size-4 shrink-0 accent-brand"
                onChange={e => cambiarCantidad(new FormData(e.currentTarget.form!).getAll('curso').length)} />
              <span>{c.titulo} · #{c.id} · {soles(c.costo)}</span>
            </label>)}
          </div>
        </fieldset>
        <Boton type="submit" disabled={cantidad < 2 || cantidad > 100} cargando={alta.isPending}>Crear paquete</Boton>
        {alta.isError && <Alerta tipo="error">{mensajeDeError(alta.error, 'No pudimos crear el paquete.')}</Alerta>}
      </form>}
    {lista.isError && <ErrorCarga mensaje="No pudimos consultar los paquetes." onReintentar={lista.refetch} />}
    <ul className="max-h-60 divide-y divide-line overflow-auto">{lista.data?.map(p => <li key={p.id} className="py-2">
      <strong>{p.nombre}</strong> · {soles(p.precioCentimos / 100)}
      <p className="text-muted">{p.cursos.join(' · ')}</p>
    </li>)}</ul>
  </section>
}
