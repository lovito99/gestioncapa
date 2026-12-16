import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { mensajeDeError } from '@/lib/api'
import { categorias } from '@/servicios/categorias'

/** HU-15 · Etiquetas de un curso ya creado; cada cambio se guarda al marcar. */
export function EtiquetasCurso({ cursoId }: { cursoId: string }) {
  const cache = useQueryClient()
  const clave = ['curso', cursoId, 'etiquetas']
  const todas = useQuery({ queryKey: ['categorias'], queryFn: categorias.listar })
  const elegidas = useQuery({ queryKey: clave, queryFn: () => categorias.etiquetasDe(cursoId) })
  const guardar = useMutation({ mutationFn: (ids: string[]) => categorias.etiquetar(cursoId, ids), onSettled: () => cache.invalidateQueries({ queryKey: clave }) })
  const etiquetas = todas.data?.filter(c => c.tipo === 'ETIQUETA') ?? []
  if (!etiquetas.length || !elegidas.data) return null
  const marcadas = elegidas.data
  return <fieldset className="space-y-2 rounded-xl border border-line bg-white p-5" disabled={guardar.isPending}>
    <legend className="sr-only">Etiquetas del curso</legend>
    <p aria-hidden className="font-serif text-xl font-bold text-ink">Clasificación</p>
    <p className="text-sm font-semibold text-ink">Etiquetas</p>
    <div className="flex flex-wrap gap-x-4 gap-y-2">{etiquetas.map(e => <label key={e.id} className="flex items-center gap-2 text-sm text-ink">
      <input type="checkbox" checked={marcadas.includes(e.id)} onChange={() => guardar.mutate(marcadas.includes(e.id) ? marcadas.filter(id => id !== e.id) : [...marcadas, e.id])} />{e.nombre}
    </label>)}</div>
    {guardar.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(guardar.error, 'No pudimos guardar las etiquetas.')}</p>}
  </fieldset>
}
