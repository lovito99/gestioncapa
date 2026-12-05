import { useState, type FormEvent } from 'react'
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
  return <section aria-label="Estado de la convocatoria" className="space-y-4">
    <Aviso tipo="advertencia" titulo={datos.estadoConvocatoria === 'CANCELADA' ? 'Curso cancelado' : 'Curso postergado'}>{datos.motivo}</Aviso>
    {datos.pagos.length > 0 && <div className="space-y-3 rounded-xl border border-line bg-white p-5">
      <h2 className="font-serif text-lg font-bold text-ink">Opciones para tus pagos</h2>
      {datos.pagos.map(pago => <Opcion key={pago.id} pago={pago} destinos={datos.destinos} actualizar={() => cache.invalidateQueries({ queryKey: clave })} />)}
    </div>}
  </section>
}

function Opcion({ pago, destinos, actualizar }: { pago: PagoCancelado; destinos: { id: string; titulo: string }[]; actualizar: () => Promise<void> }) {
  const [opcion, cambiarOpcion] = useState<OpcionCancelacion['opcion']>('DEVOLUCION')
  const solicitud = pago.solicitud
  const cambio = useMutation({ mutationFn: (datos: OpcionCancelacion) => convocatorias.elegir(pago.id, datos), onSuccess: actualizar })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    cambio.mutate(opcion === 'TRASLADO' ? { opcion, destinoId: String(datos.get('destino') ?? '') } : { opcion })
  }
  return <div className="space-y-3 border-t border-line pt-3">
    <p className="font-semibold text-ink">{pago.concepto === 'CURSO' ? 'Pago del curso' : 'Pago de constancia'} · {soles(pago.importeCentimos / 100)}</p>
    {solicitud ? <div className="space-y-1 text-sm text-muted">
      <p>{solicitud.opcion === 'TRASLADO' ? `Traslado a ${solicitud.destino}` : 'Devolución'} · {solicitud.estado === 'PENDIENTE' ? 'Pendiente de atención' : solicitud.estado === 'ATENDIDA' ? 'Atendida' : 'Rechazada'}</p>
      {solicitud.resolucion && <p>{solicitud.resolucion}</p>}
    </div> : <form className="space-y-3" onSubmit={enviar}>
      <Campo etiqueta="Qué deseas hacer con tu pago"><Selector value={opcion} onChange={evento => cambiarOpcion(evento.target.value as typeof opcion)}>
        <option value="DEVOLUCION">Solicitar devolución</option>
        <option value="TRASLADO" disabled={!destinos.length}>Trasladar a otro curso</option>
      </Selector></Campo>
      {opcion === 'TRASLADO' && <Campo etiqueta="Curso de destino" obligatorio><Selector name="destino" defaultValue="" required>
        <option value="" disabled>Selecciona el curso</option>
        {destinos.map(curso => <option key={curso.id} value={curso.id}>{curso.titulo}</option>)}
      </Selector></Campo>}
      <p className="text-sm text-muted">Administración atenderá tu solicitud. Puedes consultar el resultado aquí.</p>
      {cambio.error && <Aviso tipo="error" titulo="Solicitud sin registrar">{mensajeDeError(cambio.error, 'No pudimos registrar la solicitud.')}</Aviso>}
      <Boton type="submit" cargando={cambio.isPending}>Enviar solicitud</Boton>
    </form>}
  </div>
}
