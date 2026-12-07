import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

const base = 'inline-flex min-h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
export const botonPrimario = `${base} bg-brand text-white hover:bg-brand-ink`
export const botonSecundario = `${base} border border-brand bg-white text-brand hover:bg-brand-soft`
export const tarjetaInicio = 'flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-white p-4 shadow-[0_1px_1px_rgba(0,0,0,0.05)] sm:p-5'
export const tituloTarjeta = 'font-serif text-lg font-bold wrap-anywhere text-ink sm:text-xl'

export function Encabezado({ titulo, texto }: { titulo: string; texto: string }) {
  return <header className="flex flex-col gap-1">
    <h1 className="font-serif text-2xl font-bold wrap-anywhere text-ink">{titulo}</h1>
    <p className="text-sm text-muted">{texto}</p>
  </header>
}

/** Bloque del inicio: título, filas y, si hay más de las que caben o hace falta, un enlace a la lista. */
export function Bloque({ titulo, vacio, hay, enlace, children }: {
  titulo: string; vacio: string; hay: boolean; enlace: { to: string; texto: string }; children: ReactNode;
}) {
  const etiqueta = useId()
  return <section aria-labelledby={etiqueta} className={tarjetaInicio}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={etiqueta} className={tituloTarjeta}>{titulo}</h2>
      <Link to={enlace.to} className="text-sm font-semibold text-brand hover:underline">{enlace.texto}</Link>
    </div>
    {hay ? <ul className="flex flex-col gap-2">{children}</ul> : <p className="text-sm text-muted">{vacio}</p>}
  </section>
}

export function FilaBloque({ titulo, detalle, etiqueta, accion }: { titulo: ReactNode; detalle: ReactNode; etiqueta?: ReactNode; accion: ReactNode }) {
  return <li className="flex flex-col gap-3 rounded-lg border border-line p-3 sm:flex-row sm:items-center">
    <div className="min-w-0 flex-1 wrap-anywhere">
      <p className="text-sm font-medium text-ink sm:text-base">{titulo}</p>
      <p className="text-sm text-muted">{detalle}</p>
    </div>
    {etiqueta && <span className="self-start sm:self-auto">{etiqueta}</span>}
    {accion}
  </li>
}
