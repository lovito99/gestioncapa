import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { requisitosCurso } from '@/servicios/requisitosCurso'

export function CursoPrevio({ cursoId }: { cursoId: string }) {
  const cache = useQueryClient()
  const clave = ['cursoPrevio', cursoId]
  const consulta = useQuery({ queryKey: clave, queryFn: () => requisitosCurso.previo(cursoId) })
  const [edicion, editar] = useState<string>()
  const guardar = useMutation({
    mutationFn: (previoId: string | null) => requisitosCurso.asignarPrevio(cursoId, previoId),
    onSuccess: async () => {
      await Promise.all([clave, ['configuracionRequisitos', cursoId], ['requisitosCurso']].map(queryKey =>
        cache.invalidateQueries({ queryKey })))
      editar(undefined)
    },
  })

  if (consulta.isPending) return <Cargando texto="Cargando cursos previos…" />
  if (consulta.isError) return <ErrorCarga mensaje="No pudimos consultar el curso previo." onReintentar={consulta.refetch} />
  const actual = consulta.data.previoId ?? ''
  const seleccionado = edicion ?? actual
  return <form className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-white p-5"
    onSubmit={evento => { evento.preventDefault(); guardar.mutate(seleccionado || null) }}>
    <Campo etiqueta="Curso previo requerido" ayuda="Solo se aplica a nuevas inscripciones. El colegiado debe haber terminado el curso elegido.">
      <Selector value={seleccionado} disabled={guardar.isPending} onChange={evento => {
        editar(evento.target.value)
        guardar.reset()
      }}>
        <option value="">Ninguno</option>
        {consulta.data.disponibles.map(curso => <option key={curso.id} value={curso.id}>{curso.titulo} (#{curso.id})</option>)}
      </Selector>
    </Campo>
    {guardar.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(guardar.error, 'No pudimos guardar el curso previo.')}</p>}
    {guardar.isSuccess && <p role="status" className="text-sm text-success">Curso previo actualizado.</p>}
    <Boton type="submit" variante="secundario" disabled={seleccionado === actual} cargando={guardar.isPending}>Guardar curso previo</Boton>
  </form>
}
