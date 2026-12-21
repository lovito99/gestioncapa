import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { analizarEnlace, type Grabacion } from '@/servicios/grabaciones'

export function VerGrabacion({ cursoId, grabacion, enSesion = false }: {
  cursoId: string; grabacion: Grabacion; enSesion?: boolean
}) {
  const fuente = grabacion.url && analizarEnlace(grabacion.url)?.fuente
  if (!fuente || !grabacion.url) return null
  const texto = enSesion ? 'Ver grabación' : 'Ver'
  const estilo = enSesion
    ? 'inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-brand px-3 text-sm font-semibold text-brand hover:bg-brand-soft'
    : 'inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-ink'
  return fuente === 'DRIVE'
    ? <a href={grabacion.url} target="_blank" rel="noopener noreferrer" className={estilo}>
      {texto}<ExternalLink aria-hidden className="size-4" /><span className="sr-only"> (abre en otra pestaña)</span>
    </a>
    : <Link to={`/cursos/${cursoId}/grabaciones/${grabacion.sesionId}`} className={estilo}>{texto}</Link>
}
