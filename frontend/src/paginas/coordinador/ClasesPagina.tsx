import { DialogoCambioSesion } from '@/paginas/cursos/sesiones/AccionesSesion'
import { CircleX, Eye, Pencil, Plus } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { useRutaClases } from '@/auth/useRutaClases'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { EtiquetaEstadoClase } from '@/components/ui/Etiqueta'
import { cn } from '@/lib/cn'
import { fechaCorta, rangoHorario } from '@/lib/formato'
import { useClases } from '@/servicios/clases'
import type { Clase } from '@/types/api'

const th = 'px-4 py-3 text-left text-xs leading-5 font-medium text-muted uppercase'
const td = 'px-4 py-3.5 text-sm leading-5 text-muted'
const accion =
  'flex size-8 items-center justify-center rounded text-muted-2 hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-brand-light'

export function ClasesPagina() {
  const rutaClases = useRutaClases()
  const { data: clases, isPending, isError, refetch } = useClases()
  const [porCancelar, setPorCancelar] = useState<Clase | null>(null)
  const cerrarDialogo = useCallback(() => setPorCancelar(null), [])

  return (
    <div className="px-4 py-8 sm:px-16">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.6px] text-ink">Clases</h1>
          <p className="mt-0.5 text-sm leading-5 text-muted">Clases presenciales del CPPP Región Cusco</p>
        </div>
        <Link
          to={`${rutaClases}/nueva`}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white shadow-[0_1px_1px_rgba(0,0,0,0.05)] hover:bg-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-light"
        >
          <Plus className="size-3.5" strokeWidth={2.5} aria-hidden />
          Nueva clase
        </Link>
      </header>

      <section className="overflow-hidden rounded-xl border border-line bg-white">
        {isPending ? (
          <Cargando texto="Cargando clases…" />
        ) : isError ? (
          <ErrorCarga mensaje="No pudimos cargar las clases." onReintentar={refetch} />
        ) : clases.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">Aún no hay clases programadas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-245">
              <thead className="border-b border-line bg-surface-3">
                <tr>
                  <th className={th}>Clase</th>
                  <th className={th}>Instructor</th>
                  <th className={th}>Fecha</th>
                  <th className={th}>Horario</th>
                  <th className={th}>Lugar</th>
                  <th className={th}>Inscritos</th>
                  <th className={th}>Estado</th>
                  <th className={cn(th, "pr-6 text-right")}>Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {clases.map((clase) => {
                  const cancelada = clase.estado === 'CANCELADA'
                  return (
                    <tr key={clase.id}>
                      <td className={cn(td, 'max-w-55', cancelada ? 'text-muted' : 'font-medium text-ink')}>
                        {clase.nombre}
                      </td>
                      <td className={cn(td, 'max-w-42.5')}>{clase.instructor.nombre}</td>
                      <td className={cn(td, 'w-24')}>{fechaCorta(clase.fecha)}</td>
                      <td className={cn(td, 'w-28')}>{rangoHorario(clase.horaInicio, clase.horaFin)}</td>
                      <td className={cn(td, 'max-w-47.5')}>{clase.lugar}</td>
                      <td className={cn(td, !cancelada && 'font-medium text-ink')}>{clase.inscritos}</td>
                      <td className={td}>
                        <EtiquetaEstadoClase estado={clase.estado} />
                      </td>
                      <td className="py-3.5 pr-6 pl-4">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`${rutaClases}/${clase.id}`}
                            className={accion}
                            aria-label={`Ver detalle de ${clase.nombre}`}
                            title="Ver detalle"
                          >
                            <Eye className="size-4.5" aria-hidden />
                          </Link>
                          {!cancelada && (
                            <>
                              <Link
                                to={`${rutaClases}/${clase.id}/editar`}
                                className={accion}
                                aria-label={`Editar ${clase.nombre}`}
                                title="Editar"
                              >
                                <Pencil className="size-3.75" aria-hidden />
                              </Link>
                              <button
                                type="button"
                                onClick={() => setPorCancelar(clase)}
                                className={cn(accion, 'text-danger hover:bg-danger-soft')}
                                aria-label={`Cancelar ${clase.nombre}`}
                                title="Cancelar clase"
                              >
                                <CircleX className="size-4" aria-hidden />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {porCancelar && <DialogoCambioSesion sesion={porCancelar} clase={porCancelar} accion="cancelar" cerrar={cerrarDialogo} />}
    </div>
  )
}
