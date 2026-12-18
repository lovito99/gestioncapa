import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { mensajeDeError } from '@/lib/api'
import { cn } from '@/lib/cn'
import { ALERTA_CORREGIDOS, asistenciaSesion, type FiltroSesiones, type SesionReporte } from '@/servicios/asistenciaSesion'

const FILTROS: [FiltroSesiones, string, string?][] = [
  ['TODAS', 'Todas'],
  ['MANUAL', 'Con registro manual'],
  ['CORREGIDAS', 'Con correcciones', 'Se resaltan las que superan el 30 % de inscritos corregidos.'],
]

const supera = (fila: SesionReporte) => fila.inscritos > 0 && fila.corregidos / fila.inscritos > ALERTA_CORREGIDOS

/** Figma 14/12 · Reporte «Asistencia por sesión»: registro manual y correcciones. */
export function ReporteSesiones() {
  const [filtro, cambiarFiltro] = useState<FiltroSesiones>('TODAS')
  const consulta = useQuery({ queryKey: ['reporteSesiones', filtro], queryFn: () => asistenciaSesion.reporte(filtro) })

  return (
    <section aria-labelledby="asistencia-por-sesion" className="flex flex-col gap-4">
      <h2 id="asistencia-por-sesion" className="font-serif text-xl font-bold text-ink">Asistencia por sesión</h2>
      <fieldset className="flex flex-col gap-2 rounded-xl border border-line bg-white p-4">
        <legend className="sr-only">Mostrar sesiones</legend>
        {FILTROS.map(([valor, texto, ayuda]) => (
          <label key={valor} className={cn('flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm', filtro === valor ? 'border-brand bg-brand-soft' : 'border-muted-3')}>
            <input type="radio" name="filtroSesiones" checked={filtro === valor} onChange={() => cambiarFiltro(valor)} className="mt-1 accent-brand" />
            <span>{texto}{ayuda && <span className="block text-xs text-muted">{ayuda}</span>}</span>
          </label>
        ))}
      </fieldset>
      {consulta.isPending ? <Cargando />
        : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar las sesiones.')} onReintentar={consulta.refetch} />
        : consulta.data.length === 0 ? <p className="text-sm text-muted">No hay sesiones con ese criterio.</p>
        : <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-160 text-left text-sm">
            <thead className="bg-brand-soft text-xs text-brand-ink"><tr>
              {['Curso', 'Sesión', 'Registro', 'Corregidos', 'Aviso'].map(titulo => <th key={titulo} scope="col" className="px-3 py-2.5 font-medium">{titulo}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-line text-ink">{consulta.data.map(fila => (
              <tr key={fila.claseId} className={cn(supera(fila) && 'bg-warning-soft')}>
                <th scope="row" className="px-3 py-2.5 font-normal">{fila.curso}</th>
                <td className="px-3 py-2.5"><Link to={`/admin/clases/${fila.claseId}/asistencia`} className="text-brand underline">{fila.sesion}</Link></td>
                <td className="px-3 py-2.5">{fila.modo === 'MANUAL' ? 'Manual' : 'Automática'}</td>
                <td className="px-3 py-2.5">{fila.corregidos} de {fila.inscritos} ({fila.inscritos ? Math.round(fila.corregidos / fila.inscritos * 100) : 0} %)</td>
                <td className="px-3 py-2.5"><div className="flex flex-col items-start gap-1">
                  {supera(fila) && <Etiqueta tono="advertencia">Más del 30 %</Etiqueta>}
                  {fila.presentesSinEvidencia > 0 && <span className="font-medium text-warning">Sin QR ni conexión: {fila.presentesSinEvidencia}</span>}
                  {!supera(fila) && !fila.presentesSinEvidencia && '—'}
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>}
    </section>
  )
}
