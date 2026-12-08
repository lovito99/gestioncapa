import { useId, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { convocatorias, type OpcionCancelacion, type PagoCancelado } from '@/servicios/convocatorias'
import { soles } from './reglasCurso'

export function MiConvocatoria({ cursoId, usuarioId }: { cursoId: string; usuarioId: string }) {
  const cache = useQueryClient()
  const clave = ['miConvocatoria', cursoId, usuarioId]
  const consulta = useQuery({ queryKey: clave, queryFn: () => convocatorias.participante(cursoId), retry: false })
  if (consulta.isPending) return <Cargando texto="Cargando tu convocatoria…" />
  if (consulta.isError) return <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar tus opciones.')} onReintentar={consulta.refetch} />
  const datos = consulta.data
  const cancelado = datos.estadoConvocatoria === 'CANCELADA'
  const pagado = datos.pagos.reduce((total, pago) => total + pago.importeCentimos, 0)
  return <section aria-label="Estado de la convocatoria" className="space-y-4">
    <Aviso tipo={cancelado ? 'error' : 'advertencia'} titulo={cancelado ? 'El curso fue cancelado' : 'El curso fue postergado'}>
      <p>Motivo: {datos.motivo}</p>
      {pagado > 0 && <p>Pagaste {soles(pagado / 100)}.</p>}
    </Aviso>
    {datos.pagos.length > 0 && <div className="space-y-4 rounded-xl border border-line bg-white p-5 sm:p-6">
      <h2 className="font-serif text-xl font-bold text-ink">{datos.pagos.length === 1 ? '¿Qué hacemos con tu pago?' : '¿Qué hacemos con tus pagos?'}</h2>
      {datos.pagos.map(pago => <Opcion key={pago.id} pago={pago} varios={datos.pagos.length > 1} destinos={datos.destinos}
        actualizar={() => cache.invalidateQueries({ queryKey: clave })} />)}
    </div>}
  </section>
}

const OPCIONES = [
  { valor: 'TRASLADO', texto: 'Pasar a otro curso', ayuda: 'Usa tu pago en otro curso.' },
  { valor: 'DEVOLUCION', texto: 'Solicitar devolución', ayuda: 'El CPPP te contactará.' },
] as const

function Opcion({ pago, varios, destinos, actualizar }: { pago: PagoCancelado; varios: boolean; destinos: { id: string; titulo: string }[]; actualizar: () => Promise<void> }) {
  const [opcion, cambiarOpcion] = useState<OpcionCancelacion['opcion']>(destinos.length ? 'TRASLADO' : 'DEVOLUCION')
  const nombre = useId()
  const solicitud = pago.solicitud
  const cambio = useMutation({ mutationFn: (datos: OpcionCancelacion) => convocatorias.elegir(pago.id, datos), onSuccess: actualizar })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    cambio.mutate(opcion === 'TRASLADO' ? { opcion, destinoId: String(datos.get('destino') ?? '') } : { opcion })
  }
  return <div className={varios ? 'space-y-4 border-t border-line pt-4' : 'space-y-4'}>
    {varios && <p className="font-semibold text-ink">{pago.concepto === 'CURSO' ? 'Pago del curso' : 'Pago de constancia'} · {soles(pago.importeCentimos / 100)}</p>}
    {solicitud ? <div className="space-y-1 text-sm text-muted">
      <p>{solicitud.opcion === 'TRASLADO' ? `Traslado a ${solicitud.destino}` : 'Devolución'} · {solicitud.estado === 'PENDIENTE' ? 'Pendiente de atención' : solicitud.estado === 'ATENDIDA' ? 'Atendida' : 'Rechazada'}</p>
      {solicitud.resolucion && <p>{solicitud.resolucion}</p>}
    </div> : <form className="space-y-4" onSubmit={enviar}>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-ink-2">Elige una opción</legend>
        {OPCIONES.map(item => <label key={item.valor}
          className="flex min-h-16 items-start gap-2.5 rounded-lg border border-line px-3 py-3 has-checked:border-brand has-checked:bg-brand-soft has-disabled:opacity-60">
          <input type="radio" className="mt-1 size-4 shrink-0 accent-brand" name={nombre} value={item.valor} aria-describedby={`${nombre}-${item.valor}`}
            aria-label={item.texto} checked={opcion === item.valor} disabled={item.valor === 'TRASLADO' && !destinos.length}
            onChange={() => cambiarOpcion(item.valor)} />
          <span className="min-w-0">
            <span className="block text-sm text-ink">{item.texto}</span>
            <span id={`${nombre}-${item.valor}`} className="block text-xs text-muted">{item.valor === 'TRASLADO' && !destinos.length ? 'No hay cursos disponibles por ahora.' : item.ayuda}</span>
          </span>
        </label>)}
      </fieldset>
      {opcion === 'TRASLADO' && <Campo etiqueta="Curso de destino" obligatorio><Selector name="destino" defaultValue="" required>
        <option value="" disabled>Selecciona el curso</option>
        {destinos.map(curso => <option key={curso.id} value={curso.id}>{curso.titulo}</option>)}
      </Selector></Campo>}
      {cambio.error && <Aviso tipo="error" titulo="Solicitud sin registrar">{mensajeDeError(cambio.error, 'No pudimos registrar la solicitud.')}</Aviso>}
      <div className="flex sm:justify-end"><Boton type="submit" className="max-sm:w-full" cargando={cambio.isPending}>Enviar elección</Boton></div>
    </form>}
  </div>
}
