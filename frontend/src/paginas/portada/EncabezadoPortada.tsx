import { Grip, Menu, Search, X } from 'lucide-react'
import { useCallback, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { LogoInsignia } from '@/components/layout/Logo'
import { useModal } from '@/components/layout/useModal'
import { CPPP } from '@/lib/cppp'
import { cn } from '@/lib/cn'
import { IconoServicio } from './IconoServicio'
import { AYUDA_WHATSAPP, SERVICIOS, type Servicio } from './servicios'

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold'
const botonIcono = cn('flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand-night/40 text-white hover:bg-brand-night', foco)

/** Enlace interno o externo (en otra pestaña) de un servicio. */
export function EnlaceServicio({ servicio, className, onElegir, children }: { servicio: Pick<Servicio, 'to' | 'url'>; className: string; onElegir?: () => void; children: ReactNode }) {
  return servicio.url
    ? <a href={servicio.url} target="_blank" rel="noreferrer" className={className} onClick={onElegir}>{children}</a>
    : <Link to={servicio.to!} className={className} onClick={onElegir}>{children}</Link>
}

function Panel({ titulo, onCerrar, className, children }: { titulo: string; onCerrar: () => void; className: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  useModal(true, onCerrar, panel)
  return createPortal(
    <div className="fixed inset-0 z-50 bg-[rgba(32,35,42,0.35)]" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} className={cn('absolute overflow-y-auto bg-white outline-none', className)}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

function Cerrar({ texto, onCerrar }: { texto: string; onCerrar: () => void }) {
  return (
    <button type="button" onClick={onCerrar} aria-label={texto} className="flex size-10 items-center justify-center rounded-lg text-muted hover:bg-surface-2">
      <X className="size-5" aria-hidden />
    </button>
  )
}

const MENU: (Pick<Servicio, 'texto' | 'to' | 'url'> & { soloCelular?: boolean })[] = [
  { texto: 'Inicio', to: '/' },
  { texto: 'Cursos', to: '/capacitaciones' },
  { texto: 'Constancias', to: '/participante/certificados' },
  { texto: 'Verificar certificado', to: '/verificar' },
  { texto: 'Ayuda', url: AYUDA_WHATSAPP },
  { texto: 'Web del CPPP', url: CPPP.web.url },
  { texto: 'Regístrate', to: '/registro', soloCelular: true },
]

/** Encabezado de la portada pública: menú, buscador, ayuda, «Mis servicios» y acceso. */
export function EncabezadoPortada() {
  const [abierto, abrir] = useState<'menu' | 'servicios' | null>(null)
  const [buscar, cambiarBuscar] = useState('')
  const navegar = useNavigate()
  const cerrar = useCallback(() => abrir(null), [])

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    const texto = buscar.trim()
    navegar(texto ? `/capacitaciones?${new URLSearchParams({ buscar: texto })}` : '/capacitaciones')
  }

  return (
    <header className="sticky top-0 z-40 bg-brand text-white">
      <div className="mx-auto flex max-w-360 items-center gap-2 px-3 py-3 sm:gap-4 sm:px-9">
        <button type="button" onClick={() => abrir('menu')} aria-label="Abrir menú" aria-haspopup="dialog" className={botonIcono}>
          <Menu className="size-6" aria-hidden />
        </button>
        <Link to="/" className={cn('flex min-w-0 items-center gap-2 rounded-lg sm:gap-4', foco)} aria-label={`${CPPP.nombre} – ${CPPP.region}`}>
          <LogoInsignia alto={40} className="shrink-0" />
          <span className="truncate text-sm font-bold sm:hidden">CPPP Cusco</span>
          <span className="whitespace-nowrap text-base font-bold max-lg:hidden">CPPP · CAPACITACIONES</span>
        </Link>
        <form role="search" onSubmit={enviar} className="relative ml-2 min-w-0 max-w-70 flex-1 max-sm:hidden">
          <input type="search" value={buscar} onChange={(e) => cambiarBuscar(e.target.value)} maxLength={100} aria-label="Buscar cursos" placeholder="Buscar cursos…"
            className={cn('h-10 w-full rounded-full bg-white pr-11 pl-5 text-sm text-ink', foco)} />
          <button type="submit" aria-label="Buscar" className="absolute top-0 right-0 flex size-10 items-center justify-center rounded-full text-brand">
            <Search className="size-4" aria-hidden />
          </button>
        </form>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
          <a href={AYUDA_WHATSAPP} target="_blank" rel="noreferrer" aria-label="Ayuda por WhatsApp (abre otra pestaña)"
            className={cn('flex size-9 items-center justify-center rounded-full bg-white text-base font-bold text-brand max-md:hidden', foco)}>?</a>
          <button type="button" onClick={() => abrir('servicios')} aria-label="Mis servicios" aria-haspopup="dialog" className={botonIcono}>
            <Grip className="size-6" aria-hidden />
          </button>
          <Link to="/registro" className={cn('rounded text-sm font-medium hover:underline max-sm:hidden', foco)}>Regístrate</Link>
          <Link to="/login" className={cn('inline-flex h-10 items-center rounded-lg bg-white px-3 text-sm font-medium whitespace-nowrap text-brand hover:bg-brand-soft sm:px-4', foco)}>
            <span className="sm:hidden">Ingresar</span>
            <span className="max-sm:hidden">Iniciar sesión</span>
          </Link>
        </div>
      </div>

      {abierto === 'menu' && (
        <Panel titulo="Menú" onCerrar={cerrar} className="inset-y-0 left-0 w-4/5 max-w-100 p-4">
          <div className="flex justify-end"><Cerrar texto="Cerrar menú" onCerrar={cerrar} /></div>
          <nav aria-label="Menú de la portada">
            <ul className="flex flex-col gap-2">
              {MENU.map((opcion) => (
                <li key={opcion.texto} className={cn(opcion.soloCelular && 'sm:hidden')}>
                  <EnlaceServicio servicio={opcion} onElegir={cerrar} className="flex min-h-12 items-center rounded-lg bg-page px-5 text-base text-ink hover:bg-surface-3">
                    {opcion.texto}
                  </EnlaceServicio>
                </li>
              ))}
            </ul>
          </nav>
        </Panel>
      )}

      {abierto === 'servicios' && (
        <Panel titulo="Mis servicios" onCerrar={cerrar} className="inset-x-3 top-18 max-h-[calc(100dvh-5.5rem)] rounded-xl border border-line p-3 shadow-xl sm:left-auto sm:w-105 lg:right-40">
          <div className="flex items-center justify-between gap-3 pb-2">
            <h2 className="font-serif text-xl font-bold text-brand">Mis servicios</h2>
            <Cerrar texto="Cerrar mis servicios" onCerrar={cerrar} />
          </div>
          <ul className="grid grid-cols-3 gap-2">
            {SERVICIOS.map((servicio) => (
              <li key={servicio.texto} className="flex">
                <EnlaceServicio servicio={servicio} onElegir={cerrar} className="flex w-full flex-col items-center gap-3 rounded-lg bg-page px-1 py-4 text-center text-xs font-medium text-ink hover:bg-surface-3">
                  <IconoServicio nombre={servicio.icono} className="size-15" />
                  {servicio.texto}
                </EnlaceServicio>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </header>
  )
}
