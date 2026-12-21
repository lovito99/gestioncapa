import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { mensajeDeError } from '@/lib/api'
import { fechaCorta } from '@/lib/formato'
import { asistenciaSesion, ETIQUETA_ESTADO } from '@/servicios/asistenciaSesion'
import { TONO_ESTADO } from './estados'

/** Figma 14/12 · «Asistencia del curso» del agremiado, con correcciones y justificaciones. */
export function AsistenciaCursoPagina() {
  const { id = '' } = useParams()
  const consulta = useQuery({ queryKey: ['asistenciaCurso', id], queryFn: () => asistenciaSesion.miDetalle(id) })
  const datos = consulta.data

  return (
    <div className="mx-auto flex max-w-240 flex-col gap-4 px-4 py-8 wrap-anywhere">
      <EnlaceVolver to="/historial">Volver a mi historial</EnlaceVolver>
      <header>
        <h1 className="font-serif text-2xl font-bold text-ink">Asistencia del curso</h1>
        {datos && <p className="text-sm text-muted">{datos.curso} · {datos.porcentaje.toLocaleString('es-PE', { maximumFractionDigits: 2 })} % de asistencia</p>}
      </header>
      {consulta.isPending ? <Cargando texto="Cargando tu asistencia…" />
        : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar tu asistencia.')} onReintentar={consulta.refetch} />
        : consulta.data.sesiones.length === 0 ? <p className="text-sm text-muted">Todavía no hay sesiones dictadas.</p>
        : <ul className="flex flex-col gap-3">{consulta.data.sesiones.map(sesion => (
          <li key={sesion.id} className="flex flex-col gap-1.5 rounded-xl border border-line bg-white p-4">
            <p className="font-medium text-ink">{sesion.nombre} · {fechaCorta(sesion.fecha)}</p>
            <div className="flex gap-2">
              <Etiqueta tono={TONO_ESTADO[sesion.estado]}>{ETIQUETA_ESTADO[sesion.estado]}</Etiqueta>
              {sesion.corregida && <Etiqueta tono="advertencia">Corregida</Etiqueta>}
            </div>
            {sesion.justificacion && <p className="text-xs text-muted">{sesion.justificacion === 'PERMISO_PREVIO' ? 'Permiso previo' : 'Justificación posterior'}. No cuenta en el porcentaje hasta el tope del curso ({consulta.data.topeJustificaciones}) y no suma horas.</p>}
            {(sesion.justificacion || sesion.corregida) && sesion.motivo && <p className="text-xs text-muted">Motivo: {sesion.motivo}</p>}
          </li>
        ))}</ul>}
    </div>
  )
}
