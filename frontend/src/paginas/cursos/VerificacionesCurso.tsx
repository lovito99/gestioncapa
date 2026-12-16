import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { mensajeDeError } from '@/lib/api'
import { textoLimite } from '@/lib/plazoPago'
import { cursos } from '@/servicios/cursos'

const respuestas = {
  PENDIENTE: 'El padrón sigue sin responder. Vuelve a verificar más tarde.',
  RECHAZADA: 'La inscripción fue rechazada. El titular debe acudir al CPPP.',
  RECONFIRMAR: 'No se completó la inscripción. El titular debe revisar las condiciones del curso.',
  COMPLETADA: 'Verificación completada. Se aplicaron las condiciones de inscripción del curso.',
}

export function VerificacionesCurso({ cursoId }: { cursoId: string }) {
  const cache = useQueryClient()
  const queryKey = ['verificaciones', cursoId]
  const lista = useInfiniteQuery({
    queryKey,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => cursos.verificaciones(cursoId, pageParam),
    getNextPageParam: pagina => pagina.siguiente,
  })
  const revision = useMutation({
    mutationFn: (id: string) => cursos.revisarVerificacion(cursoId, id),
    onSettled: async () => {
      await Promise.all([cache.invalidateQueries({ queryKey }), cache.invalidateQueries({ queryKey: ['curso', cursoId] })])
    },
  })
  if (lista.isPending) return <p role="status">Consultando solicitudes…</p>
  if (lista.isError) return <Aviso tipo="error" titulo="No pudimos consultar las verificaciones">
    <Boton variante="secundario" onClick={() => lista.refetch()}>Reintentar</Boton>
  </Aviso>
  const solicitudes = lista.data.pages.flatMap(pagina => pagina.items)
  if (!solicitudes.length && !revision.data && !revision.isError) return null
  return <section aria-label="Verificaciones de inscripción" className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5">
    <h2 className="font-semibold text-ink">Verificaciones de inscripción</h2>
    {revision.data && <Aviso titulo={respuestas[revision.data.estado]} />}
    {revision.isError && <Aviso tipo="error" titulo={mensajeDeError(revision.error, 'No pudimos revisar la solicitud.')} />}
    {solicitudes.length > 0 && <p className="text-sm text-muted">Vuelve a consultar el padrón del CPPP para resolver cada solicitud.</p>}
    <ul className="divide-y divide-line">{solicitudes.map(persona => <li key={persona.id} className="flex flex-col gap-2 py-3">
      <span className="font-semibold text-ink">{persona.nombre}</span>
      <time dateTime={persona.fecha} className="text-sm text-muted">{textoLimite(persona.fecha)}</time>
      <Boton variante="secundario" aria-label={`Verificar a ${persona.nombre}`} disabled={revision.isPending}
        cargando={revision.isPending && revision.variables === persona.id} onClick={() => revision.mutate(persona.id)}>
        Verificar en el padrón
      </Boton>
    </li>)}</ul>
    {lista.hasNextPage && <Boton cargando={lista.isFetchingNextPage} onClick={() => lista.fetchNextPage()}>Ver más solicitudes</Boton>}
  </section>
}
