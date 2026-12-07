import { useCallback, useId, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { mensajeDeError } from '@/lib/api'
import { cn } from '@/lib/cn'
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

  const curso = consulta.data

  return <section className="mx-auto max-w-180 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    <div className="flex flex-wrap justify-between gap-3">
      <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
      <Link to="/admin/convocatorias" className="font-semibold text-brand underline">Avisos y solicitudes</Link>
    </div>
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-serif text-2xl font-bold text-ink">{curso?.titulo ?? 'Convocatoria del curso'}</h1>
        {curso && <Etiqueta tono={curso.alerta ? 'advertencia' : curso.estadoConvocatoria === 'CANCELADA' ? 'peligro' : curso.estadoConvocatoria === 'CONFIRMADA' ? 'exito' : 'neutro'}>
          {curso.alerta ? 'Bajo el mínimo' : etiquetasConvocatoria[curso.estadoConvocatoria]}</Etiqueta>}
      </div>
      {curso?.corteEfectivo && <p className="mt-1 text-sm text-muted">Fecha de corte: {fechaCompleta(curso.corteEfectivo)}</p>}
    </div>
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
  const [pendiente, cambiarPendiente] = useState<'POSTERGADA' | 'CANCELADA' | null>(null)
  const disponible = curso.modalidad !== 'GRABADO' && curso.estado !== 'CERRADO' && curso.estadoConvocatoria !== 'CANCELADA'
  const decidible = disponible && curso.estado === 'PUBLICADO' && !curso.iniciada
  const cerrar = useCallback(() => cambiarPendiente(null), [])
  const inscritos = curso.confirmados === 1 ? '1 inscrito' : `${curso.confirmados} inscritos`
  function enviarConfiguracion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const minimo = String(datos.get('minimo') ?? '')
    guardar({ cupoMinimo: minimo ? Number(minimo) : null, fechaCorte: String(datos.get('corte') ?? '') || null, version: curso.versionConvocatoria })
  }

  return <>
    {curso.alerta && <Aviso tipo="advertencia" titulo={`Hay ${inscritos} y el cupo mínimo es ${curso.cupoMinimo}`}>Elige qué hacer. Se avisará a todos los inscritos.</Aviso>}
    {curso.modalidad === 'GRABADO' && <Aviso titulo="Curso grabado">Esta modalidad está exenta del cupo mínimo.</Aviso>}
    <section className="space-y-2 rounded-xl border border-line bg-white p-5">
      <h2 className="font-serif text-xl font-bold text-ink">Detalle</h2>
      <p className="text-sm text-muted">{curso.primeraSesion ? `Primera sesión: ${fechaCompleta(curso.primeraSesion)}` : 'Aún no hay sesiones programadas'} · {curso.confirmados === 1 ? '1 inscripción confirmada' : `${curso.confirmados} inscripciones confirmadas`}{curso.cupoMinimo ? ` · mínimo ${curso.cupoMinimo}` : ''}</p>
      {curso.motivo && <p className="text-sm text-muted">Motivo: {curso.motivo}</p>}
    </section>
    {decidible && <div className="space-y-2">
      <div role="group" aria-label="Decisión del CPPP" className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="peligro" disabled={ocupado} onClick={() => cambiarPendiente('CANCELADA')}>Cancelar curso</Boton>
        <Boton variante="secundario" className="text-brand ring-brand" disabled={ocupado} onClick={() => cambiarPendiente('POSTERGADA')}>Postergar</Boton>
        <Boton disabled={ocupado || !curso.primeraSesion} onClick={() => decidir({ decision: 'CONFIRMADA', version: curso.versionConvocatoria })}>Confirmar curso</Boton>
      </div>
      {!curso.primeraSesion && <p className="text-sm text-muted sm:text-right">Para confirmar, primero <Link to={`/admin/cursos/${curso.id}/sesiones`} className="font-semibold text-brand underline">programa una sesión</Link>.</p>}
    </div>}
    {disponible && <form onSubmit={enviarConfiguracion} className="space-y-4 rounded-xl border border-line bg-white p-5">
      <h2 className="font-serif text-xl font-bold text-ink">Cupo mínimo</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Cupo mínimo de inscritos" ayuda="Solo cuenta la inscripción confirmada.">
          <Entrada type="number" name="minimo" min={1} max={curso.cupos} step={1} defaultValue={curso.cupoMinimo ?? ''} />
        </Campo>
        <Campo etiqueta="Fecha de corte" ayuda={curso.corteSugerido ? `Se sugiere el ${fechaCompleta(curso.corteSugerido)}. Déjala vacía para usar la sugerencia.` : 'Se sugerirá tres días antes de la primera sesión.'}>
          <Entrada type="date" name="corte" defaultValue={curso.fechaCorte ?? ''} />
        </Campo>
      </div>
      <Boton type="submit" variante="secundario" disabled={ocupado}>Guardar cupo y fecha</Boton>
    </form>}
    <DecisionConMotivo decision={pendiente} inscritos={inscritos} onCerrar={cerrar}
      onEnviar={(decision, motivo) => { cambiarPendiente(null); decidir({ decision, motivo, version: curso.versionConvocatoria }) }} />
  </>
}

function DecisionConMotivo({ decision, inscritos, onCerrar, onEnviar }: {
  decision: 'POSTERGADA' | 'CANCELADA' | null
  inscritos: string
  onCerrar: () => void
  onEnviar: (decision: 'POSTERGADA' | 'CANCELADA', motivo: string) => void
}) {
  const [motivo, cambiarMotivo] = useState('')
  const [error, cambiarError] = useState(false)
  const idMotivo = useId()
  const cancela = decision === 'CANCELADA'
  const cerrar = useCallback(() => { cambiarMotivo(''); cambiarError(false); onCerrar() }, [onCerrar])
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!decision) return
    if (!motivo.trim()) return cambiarError(true)
    cambiarMotivo(''); cambiarError(false)
    onEnviar(decision, motivo.trim())
  }

  return <Dialogo abierto={decision !== null} onCerrar={cerrar} titulo={cancela ? '¿Cancelar curso?' : 'Postergar curso'}
    acciones={<>
      <Boton variante="secundario" className="bg-transparent text-brand ring-0 hover:bg-brand-soft" onClick={cerrar}>Volver</Boton>
      <Boton type="submit" form={`${idMotivo}-form`} variante={cancela ? 'peligro' : 'primario'}>{cancela ? 'Cancelar curso' : 'Postergar curso'}</Boton>
    </>}>
    <form id={`${idMotivo}-form`} noValidate onSubmit={enviar} className="space-y-3">
      <Campo etiqueta="Motivo" obligatorio error={error ? 'Escribe el motivo para continuar.' : undefined}>
        <textarea value={motivo} onChange={evento => { cambiarMotivo(evento.target.value); cambiarError(false) }} maxLength={1000} rows={3} data-autofocus
          placeholder={cancela ? 'Explica por qué se cancela' : 'Explica por qué se posterga'}
          className={cn('w-full rounded-lg border p-3 text-sm', error ? 'border-danger' : 'border-line')} />
      </Campo>
      <p className="text-sm text-muted">{cancela
        ? `Se cancelarán las sesiones e inscripciones y se notificará a los ${inscritos}. Quienes pagaron podrán cambiar de curso o pedir devolución.`
        : `Se notificará a los ${inscritos}. Se conservan las inscripciones; las sesiones anteriores se cancelan y podrás programar las nuevas fechas.`}</p>
    </form>
  </Dialogo>
}
