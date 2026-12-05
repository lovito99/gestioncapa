import { Link } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { ErrorCarga } from '@/components/ui/Estados'
import { useAvanceRequisitos } from '@/servicios/requisitosCurso'

export function AvanceRequisitos({ cursoId, usuarioId, aula = false, mostrarError = false }: {
  cursoId: string; usuarioId: string; aula?: boolean; mostrarError?: boolean;
}) {
  const consulta = useAvanceRequisitos(cursoId, usuarioId)
  if (consulta.isError && mostrarError) return <ErrorCarga mensaje="No pudimos consultar los requisitos." onReintentar={consulta.refetch} />
  if (!consulta.data) return null
  const { previo, avance, siguientes } = consulta.data
  return <>
    {!avance && previo && !previo.completado && <Aviso tipo="advertencia" titulo="Curso previo pendiente">
      Completa <Link className="font-semibold underline" to={`/cursos/${previo.id}`}>{previo.titulo}</Link> para inscribirte.
    </Aviso>}
    {avance && <section className="space-y-3 rounded-xl border border-line bg-white p-5" aria-label="Requisitos de finalización">
      <h2 className="font-serif text-lg font-bold text-ink">Requisitos de finalización</h2>
      {avance.completado ? <p className="font-semibold text-success">Curso completado</p> : avance.cumple ?
        <p className="text-ink">Cumples los requisitos. Está pendiente la evaluación del curso.</p> :
        <ul className="list-disc space-y-2 pl-5 text-sm text-ink">{avance.pendientes.map(requisito => <li key={requisito.tipo}>
          {requisito.mensaje}
          {Boolean(requisito.materiales?.length) && <p className="mt-1 text-muted">{requisito.materiales!.join(' · ')}</p>}
        </li>)}</ul>}
      {avance.pendientes.length > 0 && !avance.completado && !aula && <Link to={`/cursos/${cursoId}/evaluaciones`} className="font-semibold text-brand underline">Ver contenido y evaluaciones</Link>}
    </section>}
    {siguientes.length > 0 && <section className="space-y-2 rounded-xl border border-line bg-white p-5" aria-label="Cursos siguientes habilitados">
      <h2 className="font-serif text-lg font-bold text-ink">Cursos siguientes habilitados</h2>
      <ul className="space-y-2">{siguientes.map(curso => <li key={curso.id}><Link className="font-semibold text-brand underline" to={`/cursos/${curso.id}`}>{curso.titulo}</Link></li>)}</ul>
    </section>}
  </>
}
