import { ReprogramarSesion } from './ReprogramarSesion'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useCallback, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { mensajeDeError } from '@/lib/api'
import { fechaConAnio, hora12 } from '@/lib/formato'
import { cursos, type DetalleCurso, type SesionCurso } from '@/servicios/cursos'
import { Boton } from '@/components/ui/Boton'
import { Dialogo } from '@/components/ui/Dialogo'
import { Accion, Tabla } from '@/components/ui/Tabla'
import { ETIQUETA_MODALIDAD } from '../formatoCurso'
import { EtiquetaModalidad, EtiquetaModalidadSesion } from '../piezasCurso'
import { lugarSesion, sesionesProgramadas } from './reglasSesion'
import { CancelarSesion } from './CancelarSesion'
import { capacidades } from '@/lib/capacidades'
import { MenuDescarga } from '@/paginas/asistenciaSesion/MenuDescarga'
import { asistenciaSesion } from '@/servicios/asistenciaSesion'

const MOTIVO: Record<DetalleCurso['modalidad'], string> = {
  HIBRIDA: 'Porque tiene sesiones virtuales y presenciales. Se calcula solo a partir de las sesiones.',
  PRESENCIAL: 'Porque todas sus sesiones son presenciales. Se calcula solo a partir de las sesiones.',
  VIRTUAL: 'Porque todas sus sesiones son virtuales. Se calcula solo a partir de las sesiones.',
  GRABADO: 'Un curso grabado no tiene sesiones con fecha: su contenido son lecciones en video.',
}

const ESTADO: Record<DetalleCurso['estado'], { texto: string; tono: 'exito' | 'neutro' | 'marca' }> = {
  PUBLICADO: { texto: 'Publicado', tono: 'exito' },
  BORRADOR: { texto: 'Borrador', tono: 'neutro' },
  CERRADO: { texto: 'Cerrado', tono: 'marca' },
}

/** S3 6.3 · Sesiones del curso con su modalidad. La modalidad del curso se calcula a partir de ellas. */
export function SesionesCursoPagina() {
  const { id = '' } = useParams()
  const [cancelada, verMotivo] = useState<SesionCurso | null>(null)
  const [reprogramada, elegirReprogramada] = useState<SesionCurso | null>(null)
  const cerrarMotivo = useCallback(() => verMotivo(null), [])
  const consulta = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id) })
  const [hoy] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }))

  if (consulta.isPending) return <Cargando texto="Cargando las sesiones del curso…" />
  if (consulta.isError) {
    return <Contenedor><ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el curso.')} onReintentar={consulta.refetch} /></Contenedor>
  }
  const curso = consulta.data
  const sesiones = sesionesProgramadas(curso.sesiones)
  const ordenadas = [...curso.sesiones].sort((a, b) => (a.fecha + a.horaInicio).localeCompare(b.fecha + b.horaInicio))
  const nombreDe = (s: SesionCurso) => s.nombre.trim() || `Sesión ${ordenadas.indexOf(s) + 1}`
  const proximaVirtual = sesiones.find(s => s.modalidad !== 'PRESENCIAL' && s.fecha >= hoy)?.id
  const puedeProgramar = curso.estado !== 'CERRADO' && curso.modalidad !== 'GRABADO'

  if (reprogramada) return <Contenedor><ReprogramarSesion curso={curso} sesion={reprogramada} nombre={nombreDe(reprogramada)} onCerrar={() => elegirReprogramada(null)} /></Contenedor>

  return (
    <Contenedor>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="font-serif text-2xl leading-8 font-bold text-ink">Sesiones del curso</h1>
          <p className="text-sm text-muted">{curso.titulo} · {curso.cupos - curso.cuposDisponibles} inscritos</p>
          <div className="flex flex-wrap gap-2">
            <Etiqueta tono={ESTADO[curso.estado].tono}>{ESTADO[curso.estado].texto}</Etiqueta>
            <EtiquetaModalidad modalidad={curso.modalidad} />
          </div>
        </div>
        {capacidades.asistenciaSesion && sesiones.length > 0 &&
          <MenuDescarga nombre={`planilla-${curso.id}`} que="Planilla" descargar={formato => asistenciaSesion.descargarPlanilla(curso.id, formato)} />}
        {puedeProgramar && (
          <Link to={`/admin/cursos/${curso.id}/sesiones/nueva`} className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-base font-semibold text-white hover:bg-brand-ink sm:h-10 sm:text-sm">
            <Plus className="size-[18px]" aria-hidden />
            Programar sesión
          </Link>
        )}
      </div>

      {sesiones.length > 0 && (
        <Aviso titulo={`El curso se muestra como «${ETIQUETA_MODALIDAD[curso.modalidad]}»`}>{MOTIVO[curso.modalidad]}</Aviso>
      )}

      {curso.sesiones.length === 0
        ? <p className="rounded-xl border border-line bg-white p-4 text-sm text-muted">Aún no hay sesiones. Programa la primera para registrar la asistencia del curso.</p>
        : <section aria-label="Sesiones"><Tabla etiqueta="Sesiones" filas={ordenadas} clave={s => s.id} columnas={[
          { titulo: 'Sesión', principal: true, celda: s => nombreDe(s) },
          { titulo: 'Fecha y hora', celda: s => <>{fechaConAnio(s.fecha)}<span className="block">{hora12(s.horaInicio)} – {hora12(s.horaFin)}</span><span className="block text-xs text-muted">{lugarSesion(s)}{s.id === proximaVirtual && ' · se habilita 15 min antes'}</span></> },
          { titulo: 'Modalidad', celda: s => <EtiquetaModalidadSesion modalidad={s.modalidad} /> },
          { titulo: 'Estado', celda: s => s.estado === 'CANCELADA' ? <Etiqueta>Cancelada</Etiqueta> : s.fecha < hoy ? <Etiqueta tono="exito">Realizada</Etiqueta> : <Etiqueta tono="marca">Programada</Etiqueta> },
          { titulo: 'Acciones', celda: s => s.estado === 'CANCELADA'
            ? <Accion etiqueta={`Ver motivo de ${nombreDe(s)}`} onClick={() => verMotivo(s)}>Ver motivo</Accion>
            : curso.estado === 'CERRADO' || s.fecha < hoy ? '—' : <span className="inline-flex flex-wrap items-center gap-1">
              <button type="button" onClick={() => elegirReprogramada(s)} aria-label={`Editar o reprogramar ${nombreDe(s)}`} className="rounded-lg px-2 py-1 font-semibold text-brand hover:underline">Reprogramar</button>
              <CancelarSesion cursoId={curso.id} sesion={s} nombre={nombreDe(s)} inscritos={curso.cupos - curso.cuposDisponibles} />
            </span> },
        ]} /></section>}
      {cancelada && <Dialogo abierto onCerrar={cerrarMotivo} titulo={`${nombreDe(cancelada)} cancelada`} acciones={<Boton variante="secundario" onClick={cerrarMotivo} data-autofocus>Cerrar</Boton>}>
        <p className="text-sm text-ink">{cancelada.motivoCancelacion ? `Motivo: ${cancelada.motivoCancelacion}` : 'No se registró un motivo.'}</p>
      </Dialogo>}
    </Contenedor>
  )
}

function Contenedor({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-300 flex-col gap-6 px-4 pt-6 pb-16 wrap-anywhere sm:pt-10">
      <EnlaceVolver to="/cursos">Volver a cursos</EnlaceVolver>
      {children}
    </div>
  )
}
