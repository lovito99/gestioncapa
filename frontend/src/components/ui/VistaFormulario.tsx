import type { ReactNode } from 'react'

/**
 * Figma 14/12: las altas y confirmaciones se muestran como una tarjeta que reemplaza
 * a la lista, no como ventana emergente.
 */
export function VistaFormulario({ titulo, detalle, seccion, acciones, children }: {
  titulo: string
  detalle?: ReactNode
  /** Título de la tarjeta */
  seccion?: string
  acciones: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4">
      {titulo && <header>
        <h1 className="font-serif text-2xl font-bold text-ink">{titulo}</h1>
        {detalle && <p className="mt-1 text-sm text-muted">{detalle}</p>}
      </header>}
      <section aria-label={seccion ?? titulo} className="flex w-full max-w-140 flex-col gap-3 rounded-xl border border-line bg-white p-5">
        {seccion && <h2 className="font-serif text-xl font-bold text-ink">{seccion}</h2>}
        {children}
        <div className="flex flex-wrap justify-end gap-3 pt-1 max-sm:flex-col max-sm:items-stretch">{acciones}</div>
      </section>
    </div>
  )
}
