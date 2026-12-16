import { useState } from 'react'
import { Boton } from '@/components/ui/Boton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Campo } from '@/components/ui/Campo'
import { Selector } from '@/components/ui/Entrada'
import { mensajeDeError } from '@/lib/api'
import { cursos, type DetalleCurso } from '@/servicios/cursos'
import { cursoPrevio } from '@/servicios/cursoPrevio'

/** HU-38 · Campo «Curso previo requerido» de un curso ya creado; se guarda al elegir. */
export function CursoPrevio({ curso }: { curso: DetalleCurso }) {
  const cache = useQueryClient()
  const [elegido, elegir] = useState<string | null>(null)
  const lista = useQuery({ queryKey: ['cursos', 'lista'], queryFn: () => cursos.listar() })
  const guardar = useMutation({
    mutationFn: (id: string) => cursoPrevio.definir(curso.id, id || null),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: ['curso', curso.id] }); elegir(null) },
  })
  const actual = curso.cursoPrevio?.id ?? ''
  return <section aria-labelledby="requisito-titulo" className="space-y-3 rounded-xl border border-line bg-white p-5">
    <h2 id="requisito-titulo" className="font-serif text-xl font-bold text-ink">Requisito para inscribirse</h2>
    <Campo etiqueta="Curso previo requerido (opcional)" ayuda="Solo podrán inscribirse quienes terminaron este curso.">
      <Selector value={elegido ?? actual} disabled={guardar.isPending} onChange={e => { guardar.reset(); elegir(e.target.value) }}>
        <option value="">Ninguno</option>
        {lista.data?.filter(c => c.id !== curso.id).map(c => <option key={c.id} value={c.id}>{c.titulo}</option>)}
      </Selector>
    </Campo>
    {guardar.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(guardar.error, 'No pudimos guardar el curso previo.')}</p>}
    <div className="flex justify-end gap-3">
      <Boton variante="secundario" disabled={elegido === null} onClick={() => { guardar.reset(); elegir(null) }}>Cancelar</Boton>
      <Boton cargando={guardar.isPending} disabled={elegido === null || elegido === actual} onClick={() => guardar.mutate(elegido!)}>Guardar cambios</Boton>
    </div>
  </section>
}
