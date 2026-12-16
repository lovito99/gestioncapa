import { cn } from '@/lib/cn'

/** Píldoras del Figma para elegir una vista o un filtro. */
export function Pestanas<T extends string>({ etiqueta, valor, opciones, onCambiar, enUnaFila = false }: {
  etiqueta: string
  valor: T
  opciones: { valor: T; texto: string }[]
  onCambiar: (valor: T) => void
  /** Muchas opciones: una sola fila que se desliza */
  enUnaFila?: boolean
}) {
  return (
    <div role="group" aria-label={etiqueta} className={cn('flex gap-2', enUnaFila ? 'overflow-x-auto pb-1' : 'flex-wrap')}>
      {opciones.map(o => (
        <button key={o.valor} type="button" aria-pressed={valor === o.valor} onClick={() => onCambiar(o.valor)}
          className={cn('shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold', valor === o.valor ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:bg-surface-2')}>
          {o.texto}
        </button>
      ))}
    </div>
  )
}
