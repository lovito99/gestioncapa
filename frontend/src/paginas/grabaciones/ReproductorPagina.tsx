import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { analizarEnlace, grabaciones } from '@/servicios/grabaciones'
import { detalleGrabacion } from './formatoGrabacion'

/** Figma 14/12 · Reproductor de una grabación de YouTube. */
export function ReproductorPagina() {
  const { id = '', sesionId = '' } = useParams()
  const consulta = useQuery({ queryKey: ['grabaciones', id], queryFn: () => grabaciones.listar(id) })
  const grabacion = consulta.data?.grabaciones.find(g => g.sesionId === sesionId)
  const video = grabacion?.url ? analizarEnlace(grabacion.url)?.video : null

  return (
    <div className="mx-auto flex max-w-240 flex-col gap-4 px-4 py-8">
      <EnlaceVolver to={`/cursos/${id}/grabaciones`}>Volver a Grabaciones</EnlaceVolver>
      {consulta.isPending ? <Cargando />
        : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar la grabación.')} onReintentar={consulta.refetch} />
        : !grabacion || !video ? <Aviso tipo="advertencia" titulo="Esta grabación no está disponible" />
        : <>
          <header>
            <h1 className="font-serif text-2xl font-bold text-ink">{grabacion.sesion}</h1>
            <p className="text-sm text-muted">{detalleGrabacion(grabacion)}</p>
          </header>
          <iframe title={`Grabación de ${grabacion.sesion}`} src={`https://www.youtube-nocookie.com/embed/${video}`}
            allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
            className="aspect-video w-full rounded-xl bg-visor" />
          <p className="text-xs text-muted">Ver la grabación no cuenta como asistencia a la sesión.</p>
        </>}
    </div>
  )
}
