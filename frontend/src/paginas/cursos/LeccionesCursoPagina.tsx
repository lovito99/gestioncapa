import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta, EtiquetaEstadoCurso } from '@/components/ui/Etiqueta'
import { mensajeDeError } from '@/lib/api'
import { modoDemoActivo } from '@/lib/aulaGrabadaDemo'
import { capacidades } from '@/lib/capacidades'
import { cn } from '@/lib/cn'
import { cursos } from '@/servicios/cursos'
import { GestionLeccionesYoutube } from './lecciones/GestionLeccionesYoutube'

/** Figma 14/12: «Lecciones del curso grabado», con las pestañas del curso. */
export function LeccionesCursoPagina() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const administra = usuario?.rol === 'ADMIN'
  const consulta = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id) })
  if (consulta.isPending) return <Cargando texto="Cargando curso…" />
  if (consulta.isError) return <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el curso.')} onReintentar={consulta.refetch} />
  const curso = consulta.data
  if (curso.modalidad !== 'GRABADO') return <Navigate to={`/cursos/${id}`} replace />
  const pestanas = [
    { texto: 'Datos generales', to: administra ? `/admin/cursos/${id}/editar` : `/cursos/${id}` },
    { texto: 'Lecciones', to: '' },
    // Las evaluaciones y los inscritos dependen de servicios que la demo o el backend pueden no tener
    ...(modoDemoActivo ? [] : [{ texto: 'Cuestionario de salida', to: administra ? `/admin/cursos/${id}/evaluaciones/configuracion` : `/instructor/cursos/${id}/evaluaciones` }]),
    ...(capacidades.datosAcademicos ? [{ texto: 'Inscritos', to: `/cursos/${id}/inscritos` }] : []),
  ]

  return <div className="mx-auto flex max-w-240 flex-col gap-4 px-4 py-8 wrap-anywhere sm:px-10">
    <nav aria-label="Ruta" className="text-sm text-muted">
      <Link className="text-brand hover:underline" to={administra ? '/cursos' : '/instructor/clases'}>{administra ? 'Cursos' : 'Mis clases'}</Link> / {curso.titulo}
    </nav>
    <header className="flex flex-wrap items-center gap-2">
      <h1 className="font-serif text-2xl font-bold text-ink">{curso.titulo}</h1>
      <Etiqueta>Grabado</Etiqueta>
      <EtiquetaEstadoCurso estado={curso.estado} />
    </header>
    <nav aria-label="Secciones del curso" className="flex gap-5 overflow-x-auto border-b border-line">
      {pestanas.map(p => p.to
        ? <Link key={p.texto} to={p.to} className="shrink-0 py-2 text-sm text-muted hover:text-ink">{p.texto}</Link>
        : <span key={p.texto} aria-current="page" className={cn('shrink-0 border-b-2 border-brand py-2 text-sm font-semibold text-brand')}>{p.texto}</span>)}
    </nav>
    {administra && <Link to={`/admin/cursos/${id}/editar`} className="self-end text-sm font-semibold text-brand hover:underline">Agregar o renombrar módulos</Link>}
    <GestionLeccionesYoutube key={id} cursoId={id} modulos={curso.modulos} />
  </div>
}
