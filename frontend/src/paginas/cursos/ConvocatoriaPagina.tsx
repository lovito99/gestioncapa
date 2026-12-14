import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta } from '@/lib/formato'
import { convocatorias, type Convocatoria } from '@/servicios/convocatorias'

const etiquetasConvocatoria = { PENDIENTE: 'Pendiente de decisión', CONFIRMADA: 'Confirmada', POSTERGADA: 'Postergada', CANCELADA: 'Cancelada' } as const

export function ConvocatoriaPagina() {
  const { id = '' } = useParams()
  const cache = useQueryClient()
  const clave = ['convocatoria', id]
  const consulta = useQuery({ queryKey: clave, queryFn: () => convocatorias.obtener(id) })
  async function actualizar(curso: Convocatoria) {
    cache.setQueryData(clave, curso)
    await Promise.all([['curso', id], ['cursos'], ['convocatorias'], ['inicio'], ['catalogo'], ['historial']].map(queryKey => cache.invalidateQueries({ queryKey })))
  }
  const guardar = useMutation({ mutationFn: (datos: Parameters<typeof convocatorias.guardar>[1]) => convocatorias.guardar(id, datos), onSuccess: actualizar })
  const decidir = useMutation({ mutationFn: (datos: Parameters<typeof convocatorias.decidir>[1]) => convocatorias.decidir(id, datos), onSuccess: actualizar })
  const error = guardar.error ?? decidir.error

  return <section className="mx-auto max-w-160 space-y-5 px-4 py-6 sm:py-10">
    <div className="flex flex-wrap justify-between gap-3">
      <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
      <Link to="/admin/convocatorias" className="font-semibold text-brand underline">Avisos y solicitudes</Link>
    </div>
    <h1 className="font-serif text-2xl font-bold text-ink">Convocatoria del curso</h1>
    {error && <Aviso tipo="error" titulo="Cambio sin guardar">{mensajeDeError(error, 'No pudimos guardar el cambio.')}</Aviso>}
    {(guardar.isSuccess || decidir.isSuccess) && <p role="status" className="text-sm font-semibold text-success">Convocatoria actualizada.</p>}
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga onReintentar={consulta.refetch}
      mensaje={mensajeDeError(consulta.error, 'No pudimos cargar la convocatoria.')} /> :
      <Formulario key={consulta.data.versionConvocatoria} curso={consulta.data} ocupado={guardar.isPending || decidir.isPending}
        guardar={entrada => { decidir.reset(); guardar.mutate(entrada) }} decidir={entrada => { guardar.reset(); decidir.mutate(entrada) }} />}
  </section>
}

function Formulario({ curso, ocupado, guardar, decidir }: { curso: Convocatoria; ocupado: boolean;
  guardar: (datos: Parameters<typeof convocatorias.guardar>[1]) => void;
  decidir: (datos: Parameters<typeof convocatorias.decidir>[1]) => void }) {
  const [decision, cambiarDecision] = useState<'CONFIRMADA' | 'POSTERGADA' | 'CANCELADA'>('CONFIRMADA')
  const disponible = curso.modalidad !== 'GRABADO' && curso.estado !== 'CERRADO' && curso.estadoConvocatoria !== 'CANCELADA'
  function enviarConfiguracion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const minimo = String(datos.get('minimo') ?? '')
    guardar({ cupoMinimo: minimo ? Number(minimo) : null, fechaCorte: String(datos.get('corte') ?? '') || null, version: curso.versionConvocatoria })
  }
  function enviarDecision(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const version = curso.versionConvocatoria
    decidir(decision === 'CONFIRMADA' ? { decision, version } : { decision, version, motivo: String(datos.get('motivo') ?? '').trim() })
  }

  return <>
    <section className="space-y-2 rounded-xl border border-line bg-white p-5">
      <h2 className="font-serif text-lg font-semibold text-ink">{curso.titulo}</h2>
      <p className="font-semibold text-ink">{etiquetasConvocatoria[curso.estadoConvocatoria]}</p>
      <p className="text-sm text-muted">{curso.confirmados} inscripciones confirmadas{curso.cupoMinimo && ` · mínimo ${curso.cupoMinimo}`}.</p>
      {curso.corteEfectivo && <p className="text-sm text-muted">Fecha de corte: {fechaCompleta(curso.corteEfectivo)}.</p>}
      {curso.motivo && <p className="text-sm text-muted">{curso.motivo}</p>}
    </section>
    {curso.alerta && <Aviso tipo="advertencia" titulo="Cupo mínimo sin alcanzar">Revisa la convocatoria y decide si confirmas, postergas o cancelas el curso.</Aviso>}
    {curso.modalidad === 'GRABADO' && <Aviso titulo="Curso grabado">Esta modalidad está exenta del cupo mínimo.</Aviso>}
    {disponible && <form onSubmit={enviarConfiguracion} className="space-y-4 rounded-xl border border-line bg-white p-5">
      <h2 className="font-serif text-lg font-semibold text-ink">Cupo y fecha de corte</h2>
      <Campo etiqueta="Cupo mínimo" ayuda="Solo cuenta la inscripción confirmada.">
        <Entrada type="number" name="minimo" min={1} max={curso.cupos} step={1} defaultValue={curso.cupoMinimo ?? ''} />
      </Campo>
      <Campo etiqueta="Fecha de corte" ayuda={curso.corteSugerido ? `Se sugiere el ${fechaCompleta(curso.corteSugerido)}. Déjala vacía para usar la sugerencia.` : 'Se sugerirá tres días antes de la primera sesión.'}>
        <Entrada type="date" name="corte" defaultValue={curso.fechaCorte ?? ''} />
      </Campo>
      <Boton type="submit" disabled={ocupado}>Guardar cupo y fecha</Boton>
    </form>}
    {disponible && curso.estado === 'PUBLICADO' && !curso.iniciada && <form onSubmit={enviarDecision} className="space-y-4 rounded-xl border border-line bg-white p-5">
      <h2 className="font-serif text-lg font-semibold text-ink">Decisión del CPPP</h2>
      <Campo etiqueta="Decisión"><Selector value={decision} onChange={evento => cambiarDecision(evento.target.value as typeof decision)}>
        <option value="CONFIRMADA">Confirmar curso</option><option value="POSTERGADA">Postergar curso</option><option value="CANCELADA">Cancelar curso</option>
      </Selector></Campo>
      {decision !== 'CONFIRMADA' && <Campo etiqueta="Motivo" obligatorio>
        <textarea name="motivo" required maxLength={1000} rows={3} className="w-full rounded-lg border border-line p-3" />
      </Campo>}
      {decision === 'POSTERGADA' && <p className="text-sm text-muted">Se conservan las inscripciones. Las sesiones anteriores se cancelan y podrás programar otras antes de confirmar.</p>}
      {decision === 'CANCELADA' && <p className="text-sm text-muted">Se cancelarán las sesiones e inscripciones y se enviará el motivo a los inscritos.</p>}
      {decision === 'CONFIRMADA' && !curso.primeraSesion && <Link to={`/admin/cursos/${curso.id}/sesiones`} className="block font-semibold text-brand underline">Programar sesión</Link>}
      <Boton type="submit" disabled={ocupado || (decision === 'CONFIRMADA' && !curso.primeraSesion)}>Aplicar decisión</Boton>
    </form>}
  </>
}
