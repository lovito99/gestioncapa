import { useId } from 'react'
import { cn } from '@/lib/cn'

export type OpcionSegmento<T extends string> = { valor: T; texto: string; activa?: string }

/** Selector en una fila del Figma: un grupo de radios que se ve como botones pegados. */
export function Segmentado<T extends string>({ etiqueta, valor, opciones, onCambiar, deshabilitado = false }: {
  etiqueta: string
  valor: T | null
  opciones: OpcionSegmento<T>[]
  onCambiar: (valor: T) => void
  deshabilitado?: boolean
}) {
  const nombre = useId()
  return (
    <fieldset disabled={deshabilitado} className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-lg border border-muted-3 bg-white p-[3px] disabled:opacity-60">
      <legend className="sr-only">{etiqueta}</legend>
      {opciones.map(opcion => (
        <label key={opcion.valor} className={cn('cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-brand-light',
          opcion.valor === valor ? opcion.activa ?? 'bg-brand text-white' : 'text-muted hover:bg-surface-3', deshabilitado && 'cursor-not-allowed')}>
          <input type="radio" name={nombre} value={opcion.valor} checked={opcion.valor === valor} onChange={() => onCambiar(opcion.valor)} className="sr-only" />
          {opcion.texto}
        </label>
      ))}
    </fieldset>
  )
}
