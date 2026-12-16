import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { promociones } from '@/servicios/promociones'
import { soles } from './reglasCurso'

export function PaquetesCatalogo() {
  const navegar = useNavigate()
  const cache = useQueryClient()
  const lista = useQuery({ queryKey: ['paquetes'], queryFn: promociones.paquetes })
  const compra = useMutation({
    mutationFn: promociones.comprar,
    onSuccess: async ({ cursoId }) => {
      await Promise.all(['curso', 'cursos', 'historial', 'participante', 'avisos'].map(clave => cache.invalidateQueries({ queryKey: [clave] })))
      navegar('/cursos/' + cursoId + '/pagar')
    },
  })
  if (lista.isError) return <ErrorCarga mensaje="No pudimos consultar los paquetes." onReintentar={lista.refetch} />
  if (!lista.data?.length) return null
  return <section aria-label="Paquetes de cursos" className="space-y-2">
    <h2 className="text-lg font-semibold">Paquetes de cursos</h2>
    <p className="text-sm text-muted">Reserva todos los cursos juntos. Una sola orden de pago confirma todas las inscripciones.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {lista.data.map(p => <article className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4" key={p.id}>
        <h3 className="font-semibold">{p.nombre}</h3>
        <ul className="flex-1 list-disc pl-4 text-sm text-muted">{p.cursos.map((titulo, indice) => <li key={indice}>{titulo}</li>)}</ul>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>{soles(p.precioCentimos / 100)}</strong>
          <Boton disabled={compra.isPending} cargando={compra.isPending && compra.variables === p.id}
            onClick={() => compra.mutate(p.id)}>Comprar paquete</Boton>
        </div>
        {compra.isError && compra.variables === p.id && <Alerta tipo="error">{mensajeDeError(compra.error, 'No pudimos reservar el paquete.')}</Alerta>}
      </article>)}
    </div>
  </section>
}
