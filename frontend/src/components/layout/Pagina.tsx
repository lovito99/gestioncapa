import type { ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Encabezado, type VarianteEncabezado } from './Encabezado'
import { BarraLateral } from './Navegacion'
import { PiePagina } from './PiePagina'

/** Estructura común: encabezado del CPPP con el menú del rol, contenido y pie. */
export function PaginaConEncabezado({ sinPie = false }: { sinPie?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <Encabezado />
      <div className="flex flex-1">
        <BarraLateral />
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
      {!sinPie && <PiePagina />}
    </div>
  )
}

/** Estructura de las pantallas sin sesión (login, registro): encabezado y pie del CPPP. */
export function PaginaPublica({ children, className, encabezado }: { children: ReactNode; className?: string; encabezado?: VarianteEncabezado }) {
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <Encabezado variante={encabezado} />
      <div className="flex flex-1">
        <BarraLateral />
        <div className={cn('flex min-w-0 flex-1 flex-col', className)}>{children}</div>
      </div>
      <PiePagina />
    </div>
  )
}
