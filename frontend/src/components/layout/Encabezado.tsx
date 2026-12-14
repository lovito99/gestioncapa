import { Award, LogOut, UserRound } from 'lucide-react'
import { Link, useNavigate,useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { inicioPorRol } from '@/auth/inicioPorRol'
import { cn } from '@/lib/cn'
import { CPPP } from '@/lib/cppp'
import { loginDelCursoActual } from '@/lib/retornoCurso'
import { LogoInsignia } from './Logo'
import { Navegacion } from './Navegacion'

export function BotonCerrarSesion({ className }: { className?: string }) {
  const { cerrar } = useAuth()
  const navegar = useNavigate()
  return (
    <button
      type="button"
      onClick={async () => {
        await cerrar()
        navegar('/login', { replace: true })
      }}
      className={cn(
        'flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold whitespace-nowrap text-muted-2 hover:bg-surface-3',
        className,
      )}
    >
      <LogOut className="size-3.5" aria-hidden />
      Cerrar sesión
    </button>
  )
}

/**
 * Sin sesión, qué acciones muestra: `completo` (constancias e inicio de sesión), `portada`
 * (solo inicio de sesión, Figma 1.0) o `acceso` (solo la web del CPPP, Figma 1.1).
 */
export type VarianteEncabezado = 'completo' | 'portada' | 'acceso'

/** Encabezado institucional del CPPP (HU-49); con sesión suma el menú del rol. */
export function Encabezado({ variante = 'completo' }: { variante?: VarianteEncabezado }) {
  const { usuario } = useAuth()
  const ubicacion=useLocation()

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white print:hidden">
      <div className="px-4 sm:px-10">
        <div className="mx-auto flex max-w-300 flex-wrap items-center justify-between gap-3 py-2.5 sm:px-6 sm:py-3">
          {/* En celular el Figma acorta el nombre y pone el enlace a la web debajo */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link to={usuario ? inicioPorRol(usuario) : '/'} className="shrink-0 rounded-lg" aria-label={`${CPPP.nombre} – ${CPPP.region}`}>
              <LogoInsignia alto={36} className="sm:hidden" />
              <LogoInsignia alto={44} className="max-sm:hidden" />
            </Link>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-serif text-sm font-bold text-ink sm:text-base">
                <span className="sm:hidden">CPPP {CPPP.region}</span>
                <span className="max-sm:hidden">{CPPP.nombre}</span>
              </span>
              <span className="text-xs leading-4 font-medium tracking-[0.96px] text-brand uppercase max-sm:hidden">{CPPP.region}</span>
              <a href={CPPP.web.url} target="_blank" rel="noreferrer" className="text-xs leading-4 font-medium text-brand underline sm:hidden">
                Ir a la web del CPPP ↗
              </a>
            </span>
          </div>
          <div className={cn('flex shrink-0 items-center gap-2 sm:gap-6',!usuario&&variante==='completo'&&'w-full justify-between sm:w-auto sm:justify-end')}>
            <a
              href={CPPP.web.url}
              target="_blank"
              rel="noreferrer"
              className={cn(
                'text-sm whitespace-nowrap text-brand underline hover:text-brand-ink',
                usuario ? 'hidden lg:inline' : 'max-sm:hidden',
              )}
            >
              Ir a la web del CPPP ↗
            </a>
            {!usuario && variante === 'portada' && (
              <Link to="/login" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-brand px-4 text-sm font-semibold whitespace-nowrap text-white hover:bg-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:text-base">
                Iniciar sesión
              </Link>
            )}
            {!usuario && variante === 'completo' && <>
              {/* S3 5.0/5.1: en celular son dos botones del mismo ancho; en escritorio, enlace con ícono y botón */}
              <Link to="/verificar" className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg px-2 text-[13px] font-semibold whitespace-nowrap text-brand ring-1 ring-brand ring-inset sm:gap-1.5 sm:px-0 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-10 sm:flex-none sm:ring-0 sm:hover:underline">
                <Award className="size-4 shrink-0 sm:size-[18px]" aria-hidden />Consultar constancias
              </Link>
              <Link to={loginDelCursoActual(ubicacion.pathname,ubicacion.search)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-10 sm:flex-none">
                <UserRound className="size-[18px] shrink-0 max-sm:hidden" aria-hidden />Iniciar sesión
              </Link>
            </>}
            {usuario && (
              <>
                <span className="hidden text-sm whitespace-nowrap text-muted-2 md:inline">
                  {usuario.nombre} · {usuario.cargo}
                </span>
                <Link to="/perfil" className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold whitespace-nowrap text-brand hover:bg-surface-3">
                  <UserRound className="size-4" aria-hidden /> Mi perfil
                </Link>
                <BotonCerrarSesion />
              </>
            )}
          </div>
        </div>
      </div>
      <Navegacion />
    </header>
  )
}
