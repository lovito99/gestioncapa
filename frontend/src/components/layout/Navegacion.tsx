import { Menu, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { capacidades } from '@/lib/capacidades'
import { modoDemoActivo } from '@/lib/aulaGrabadaDemo'
import { cn } from '@/lib/cn'
import { CPPP } from '@/lib/cppp'
import type { Rol } from '@/types/api'
import { useModal } from './useModal'

type Opcion = { to: string; texto: string; end?: boolean }

const REUNIONES: Opcion = { to: '/reuniones', texto: 'Reuniones virtuales' }
const INICIO: Opcion = { to: '/inicio', texto: 'Inicio', end: true }
const PERFIL: Opcion = { to: '/perfil', texto: 'Mi perfil', end: true }

/**
 * Menú de cada rol según la barra lateral del Figma: después de Inicio van las opciones del diseño, en su
 * orden. Al final quedan las que existen en la aplicación pero el diseño aún no incluye.
 * «+ Nueva clase» vive en la lista de clases y «Escanear QR» en el detalle de cada clase.
 */
const OPCIONES: Record<Rol, Opcion[]> = {
  ADMIN: [
    { to: '/cursos', texto: 'Cursos' },
    { to: '/admin/clases', texto: 'Clases' },
    { to: '/admin/pagos', texto: 'Pagos' },
    { to: '/admin/certificados', texto: 'Certificados' },
    { to: '/admin/usuarios', texto: 'Usuarios', end: true },
    { to: '/admin/reportes', texto: 'Reportes', end: true },
    { to: '/admin/notificaciones/correo', texto: 'Correos' },
    { to: '/admin/historial', texto: 'Historiales', end: true },
    ...(capacidades.sedes ? [{ to: '/admin/sedes', texto: 'Sedes' }] : []),
    ...(capacidades.categorias ? [{ to: '/admin/categorias', texto: 'Categorías' }] : []),
    ...(capacidades.cupones ? [{ to: '/admin/cupones', texto: 'Cupones y paquetes' }] : []),
    ...(capacidades.programas ? [{ to: '/programas', texto: 'Programas' }] : []),
    ...(capacidades.verificacion ? [{ to: '/admin/verificaciones', texto: 'Verificaciones' }] : []),
    ...(!modoDemoActivo ? [{ to: '/admin/convocatorias', texto: 'Convocatorias' }] : []),
    REUNIONES,
    { to: '/admin', texto: 'Estado del sistema', end: true },
  ],
  INSTRUCTOR: [{ to: '/instructor/clases', texto: 'Mis clases' }, { to: '/cursos', texto: 'Mis cursos' }, REUNIONES],
  AGREMIADO: [
    { to: '/catalogo', texto: 'Catálogo', end: true },
    { to: '/participante/cursos', texto: 'Mis cursos' },
    { to: '/historial', texto: 'Historial', end: true },
    { to: '/participante/mi-qr', texto: 'Mi QR' },
    { to: '/participante/certificados', texto: 'Mis certificados' },
    { to: '/participante/escanear', texto: 'Registrar asistencia' },
    ...(capacidades.programas ? [{ to: '/programas', texto: 'Programas' }] : []),
  ],
}

function Enlaces({ opciones, onElegir }: { opciones: Opcion[]; onElegir?: () => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {opciones.map(({ to, texto, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end}
            onClick={onElegir}
            className={({ isActive }) =>
              cn(
                'relative flex min-h-11 items-center rounded-lg px-6 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand',
                isActive
                  ? 'bg-surface-3 font-semibold text-brand before:absolute before:inset-y-3 before:left-3 before:w-1 before:rounded-full before:bg-brand'
                  : 'text-ink hover:bg-surface-2',
              )
            }
          >
            {texto}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

function Titulo() {
  return <p className="px-3 pb-2 text-xs font-medium tracking-[0.96px] text-muted uppercase">Menú</p>
}

/** Barra lateral de escritorio. La web del CPPP y «Cerrar sesión» quedan solo en el encabezado. */
export function BarraLateral() {
  const { usuario } = useAuth()
  if (!usuario) return null

  return (
    <aside className="hidden w-60 shrink-0 border-r border-line bg-white lg:block print:hidden">
      <nav aria-label="Navegación principal" className="sticky top-20 max-h-[calc(100dvh-5rem)] overflow-y-auto px-3 py-5">
        <Titulo />
        <Enlaces opciones={[INICIO, ...(OPCIONES[usuario.rol] ?? [])]} />
      </nav>
    </aside>
  )
}

/** Botón ☰ del encabezado en celular y el cajón lateral con el menú del rol. */
export function CajonNavegacion() {
  const { usuario, cerrar } = useAuth()
  const navegar = useNavigate()
  const { pathname } = useLocation()
  // Se guarda la ruta donde se abrió: al navegar, el cajón queda cerrado sin efectos extra
  const [abiertoEn, abrirEn] = useState<string | null>(null)
  const abierto = abiertoEn === pathname
  const panel = useRef<HTMLDivElement>(null)
  const cerrarCajon = useCallback(() => abrirEn(null), [])

  useModal(abierto, cerrarCajon, panel)
  // En pantallas anchas ya está la barra lateral
  useEffect(() => {
    if (!abierto) return
    const ancho = window.matchMedia('(min-width: 64rem)')
    ancho.addEventListener('change', cerrarCajon)
    return () => ancho.removeEventListener('change', cerrarCajon)
  }, [abierto, cerrarCajon])

  if (!usuario) return null

  return (
    <>
      <button
        type="button"
        onClick={() => abrirEn(pathname)}
        aria-label="Abrir menú"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        className="-ml-1 flex size-10 shrink-0 items-center justify-center rounded-lg text-brand hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-brand lg:hidden"
      >
        <Menu className="size-6" aria-hidden />
      </button>
      {abierto && createPortal(
        <div
          className="fixed inset-0 z-50 bg-[rgba(32,35,42,0.55)] lg:hidden"
          onMouseDown={(e) => e.target === e.currentTarget && cerrarCajon()}
        >
          <div
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Menú"
            className="flex h-full w-4/5 max-w-72 flex-col overflow-y-auto bg-white px-4 py-4 outline-none"
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={cerrarCajon}
                aria-label="Cerrar menú"
                className="-ml-2 flex size-10 items-center justify-center rounded-lg text-muted hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand"
              >
                <X className="size-5" aria-hidden />
              </button>
              <p className="text-xs font-medium tracking-[0.96px] text-muted uppercase" aria-hidden>Menú</p>
            </div>
            <nav aria-label="Navegación principal" className="mt-2">
              <Enlaces opciones={[INICIO, ...(OPCIONES[usuario.rol] ?? []), PERFIL]} onElegir={cerrarCajon} />
            </nav>
            <div className="mt-4 flex flex-col items-start gap-1 border-t border-line pt-3">
              <a href={CPPP.web.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center px-3 text-sm text-brand">
                Ir a la web del CPPP ↗
              </a>
              <button
                type="button"
                onClick={async () => {
                  cerrarCajon()
                  await cerrar()
                  navegar('/login', { replace: true })
                }}
                className="flex min-h-11 items-center px-3 text-sm text-brand"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
