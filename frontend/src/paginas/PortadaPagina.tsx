import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { inicioPorRol } from '@/auth/inicioPorRol'
import { useAuth } from '@/auth/useAuth'
import { PiePagina } from '@/components/layout/PiePagina'
import { capacidades } from '@/lib/capacidades'
import { cn } from '@/lib/cn'
import { EncabezadoPortada, EnlaceServicio } from './portada/EncabezadoPortada'
import { IconoServicio } from './portada/IconoServicio'
import { ACCESOS, FOTOS_PORTADA } from './portada/servicios'

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold'

/** Portada pública (Figma «Inicio»): presenta las capacitaciones y lleva a los servicios. */
export function PortadaPagina() {
  const { usuario } = useAuth()
  const { search } = useLocation()
  // Los enlaces de búsqueda guardados de cuando la raíz era el catálogo siguen funcionando
  if (new URLSearchParams(search).has('buscar')) return <Navigate to={`/capacitaciones${search}`} replace />
  if (usuario) return <Navigate to={inicioPorRol(usuario)} replace />

  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <EncabezadoPortada />
      <main className="flex-1">
        <Presentacion />
        <section aria-labelledby="titulo-accesos" className="px-4 py-6 sm:px-10 sm:py-8">
          <div className="mx-auto flex max-w-280 flex-col gap-4">
            <h2 id="titulo-accesos" className="font-serif text-xl font-bold text-ink sm:text-[28px] sm:leading-9">¿Qué quieres hacer hoy?</h2>
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-6">
              {ACCESOS.map((acceso) => (
                <li key={acceso.texto} className="flex">
                  <EnlaceServicio servicio={acceso} className={cn('flex w-full flex-col items-center gap-3 rounded-xl bg-white px-2 py-4 text-center text-xs font-medium text-ink shadow-[0_1px_3px_rgba(0,0,0,0.06)] hover:bg-surface-2', foco)}>
                    <IconoServicio nombre={acceso.icono} className="size-15" />
                    {acceso.texto}
                  </EnlaceServicio>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
      <PiePagina />
    </div>
  )
}

function Presentacion() {
  const [actual, cambiarActual] = useState(0)
  const foto = FOTOS_PORTADA[actual]
  return (
    <section aria-label="Presentación" className="relative isolate flex min-h-105 overflow-hidden bg-brand-dark sm:min-h-130">
      {foto && <>
        <img src={foto.src} alt={foto.descripcion} className="absolute inset-0 -z-10 size-full object-cover object-bottom sm:object-center" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-b from-brand-dark via-brand-dark/80 to-transparent sm:bg-linear-to-r" />
      </>}
      <div className="mx-auto flex w-full max-w-280 flex-col items-start justify-center gap-5 px-4 pt-8 pb-24 sm:px-10 lg:px-0">
        <h1 className="max-w-150 font-serif text-2xl leading-8 font-bold text-white sm:text-[32px] sm:leading-10">
          Capacitaciones para docentes de la región Cusco
        </h1>
        <p className="max-w-160 text-base leading-6 text-white">Cursos presenciales, virtuales y grabados, con constancia verificable por código QR.</p>
        <Link to="/capacitaciones" className={cn('inline-flex h-13 items-center justify-center rounded-lg bg-white px-7 text-base font-medium text-brand hover:bg-brand-soft', foco)}>
          Ver cursos
        </Link>
      </div>
      {FOTOS_PORTADA.length > 1 && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center max-sm:justify-start max-sm:px-3">
          {FOTOS_PORTADA.map((f, i) => (
            <button key={f.src} type="button" onClick={() => cambiarActual(i)} aria-label={`Ver foto ${i + 1}`} aria-current={i === actual} className={cn('flex size-7 items-center justify-center rounded-full', foco)}>
              <span className={cn('size-3 rounded-full', i === actual ? 'bg-white' : 'bg-white/50')} />
            </button>
          ))}
        </div>
      )}
      <Link to={capacidades.constanciasDni ? '/verificar?por=dni' : '/verificar'}
        className={cn('absolute right-3 bottom-4 flex h-17 items-center gap-3 rounded-xl bg-white px-6 text-sm font-medium text-ink shadow-lg hover:bg-brand-soft max-sm:hidden sm:text-base', foco)}>
        <IconoServicio nombre="verificar" className="size-8" />
        CONSULTA TUS CONSTANCIAS
      </Link>
    </section>
  )
}
