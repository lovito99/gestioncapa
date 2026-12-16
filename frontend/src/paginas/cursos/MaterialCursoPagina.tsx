import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { modoDemoActivo } from '@/lib/aulaGrabadaDemo'
import { cursos } from '@/servicios/cursos'
import { ModuloMaterial } from './ModuloMaterial'

/** Figma 14/12: «Material del curso» del instructor, con sus módulos. */
export function MaterialCursoPagina() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const consulta = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id) })
  const volver = usuario?.rol === 'ADMIN' ? { to: `/cursos/${id}`, texto: 'Volver al curso' } : { to: '/instructor/clases', texto: 'Volver a mis clases' }

  return <div className="mx-auto flex max-w-200 flex-col gap-4 px-4 py-8 wrap-anywhere sm:px-10">
    <EnlaceVolver to={volver.to}>{volver.texto}</EnlaceVolver>
    {consulta.isPending ? <Cargando texto="Cargando material…" />
      : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el material.')} onReintentar={consulta.refetch} />
      : <>
        <header>
          <h1 className="font-serif text-2xl font-bold text-ink">Material del curso</h1>
          <p className="mt-1 text-sm text-muted">{consulta.data.titulo}</p>
        </header>
        <ol className="space-y-4">{consulta.data.modulos.map((modulo, indice) =>
          <ModuloMaterial key={modulo.id} cursoId={id} modulo={modulo} puedeAgregar>
            {indice === 0 && !modoDemoActivo && <Link to={`/instructor/cursos/${id}/requisitos`}
              className="inline-flex min-h-11 items-center rounded-lg px-5 text-sm font-semibold text-brand ring-1 ring-brand ring-inset hover:bg-brand-soft sm:min-h-10">Requisitos del curso</Link>}
          </ModuloMaterial>)}
        </ol>
      </>}
  </div>
}
