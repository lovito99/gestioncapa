import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type Columna<T> = {
  titulo: string
  celda: (fila: T) => ReactNode
  /** En celular la columna principal encabeza la tarjeta y no repite su título */
  principal?: boolean
}

/**
 * Tabla del Figma. En celular cada fila se muestra como una tarjeta;
 * los roles explícitos conservan la semántica de tabla al cambiar la disposición.
 */
export function Tabla<T>({ etiqueta, columnas, filas, clave, resaltar }: {
  etiqueta: string
  columnas: Columna<T>[]
  filas: T[]
  clave: (fila: T) => string
  resaltar?: (fila: T) => boolean
}) {
  return (
    <div className="sm:overflow-x-auto sm:rounded-xl sm:border sm:border-line sm:bg-white">
      <table role="table" aria-label={etiqueta} className="w-full text-left text-sm text-ink max-sm:block">
        <thead className="bg-brand-soft text-xs text-brand-ink max-sm:sr-only">
          <tr>{columnas.map(c => <th key={c.titulo} scope="col" className="px-3 py-2.5 font-medium">{c.titulo}</th>)}</tr>
        </thead>
        <tbody className="sm:divide-y sm:divide-line max-sm:flex max-sm:flex-col max-sm:gap-3">
          {filas.map(fila => (
            <tr key={clave(fila)} role="row" className={cn('max-sm:flex max-sm:flex-col max-sm:gap-1.5 max-sm:rounded-xl max-sm:border max-sm:border-line max-sm:bg-white max-sm:p-4', resaltar?.(fila) && 'bg-warning-soft')}>
              {columnas.map(c => (
                <td key={c.titulo} role="cell" className={cn('px-3 py-2.5 max-sm:p-0', c.principal && 'max-sm:font-semibold', c.titulo.startsWith('Acci') ? 'max-sm:flex max-sm:flex-col max-sm:gap-2 max-sm:pt-1' : !c.principal && 'max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:text-right')}>
                  {!c.principal && !c.titulo.startsWith('Acci') && <span className="mr-1 text-xs text-muted sm:hidden">{c.titulo}:</span>}
                  {c.principal || c.titulo.startsWith('Acci') ? c.celda(fila) : <div className="min-w-0">{c.celda(fila)}</div>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Acción de texto dentro de una fila («Editar», «Desactivar»). */
export function Accion({ children, onClick, etiqueta, peligro = false, deshabilitada = false }: {
  children: ReactNode
  onClick: () => void
  etiqueta?: string
  peligro?: boolean
  deshabilitada?: boolean
}) {
  return (
    <button type="button" onClick={onClick} aria-label={etiqueta} disabled={deshabilitada}
      className={cn('mr-3 font-semibold hover:underline disabled:opacity-50 max-sm:mr-0 max-sm:min-h-11 max-sm:w-full max-sm:rounded-lg max-sm:border max-sm:border-current', peligro ? 'text-danger' : 'text-brand')}>
      {children}
    </button>
  )
}

/** Título, subtítulo y acción principal de una pantalla de gestión. */
export function EncabezadoPagina({ titulo, detalle, children }: { titulo: string; detalle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 max-sm:flex-col max-sm:items-stretch">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">{titulo}</h1>
        {detalle && <p className="mt-1 text-sm text-muted">{detalle}</p>}
      </div>
      {children}
    </header>
  )
}
