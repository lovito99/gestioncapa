import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { convocatorias, type ResolucionCancelacion, type SolicitudCancelacion } from '@/servicios/convocatorias'
import { soles } from '../cursos/reglasCurso'

const clave = ['convocatorias']
const etiquetasSolicitud: Record<SolicitudCancelacion['estado'], string> = { PENDIENTE: 'Pendiente', ATENDIDA: 'Atendida', RECHAZADA: 'Rechazada' }

export function ConvocatoriasPagina() {
  const consulta = useQuery({ queryKey: clave, queryFn: convocatorias.bandeja })
  return <div className="mx-auto max-w-240 space-y-6 px-4 py-8 sm:px-6">
    <h1 className="font-serif text-2xl font-bold text-ink">Convocatorias de cursos</h1>
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga onReintentar={consulta.refetch}
      mensaje={mensajeDeError(consulta.error, 'No pudimos cargar las convocatorias.')} /> : <>
      <section className="space-y-3 rounded-xl border border-line bg-white p-5" aria-label="Avisos de cupo mínimo">
        <h2 className="font-serif text-lg font-semibold text-ink">Avisos de cupo mínimo</h2>
        {!consulta.data.avisos.length ? <p className="text-sm text-muted">No hay avisos por revisar.</p> : <ul className="divide-y divide-line">
          {consulta.data.avisos.map(curso => <li key={curso.id} className="py-3">
            <Link className="font-semibold text-brand underline" to={`/admin/cursos/${curso.id}/convocatoria`}>{curso.titulo}</Link>
            <p className="text-sm text-muted">Cupo mínimo: {curso.cupoMinimo}.</p>
          </li>)}
        </ul>}
      </section>
      <section className="space-y-3 rounded-xl border border-line bg-white p-5" aria-label="Solicitudes de pagos cancelados">
        <h2 className="font-serif text-lg font-semibold text-ink">Solicitudes de traslado y devolución</h2>
        {!consulta.data.solicitudes.length ? <p className="text-sm text-muted">No hay solicitudes registradas.</p> : <ul className="divide-y divide-line">
          {consulta.data.solicitudes.map(solicitud => <li key={solicitud.pagoId} className="space-y-2 py-4">
            <h3 className="font-semibold text-ink">{solicitud.agremiado} · {soles(solicitud.importeCentimos / 100)}</h3>
            <p className="text-sm text-muted">{solicitud.curso} · {solicitud.opcion === 'TRASLADO' ? `Traslado a ${solicitud.destino}` : 'Devolución'}</p>
            <p className="text-sm font-medium text-ink">{etiquetasSolicitud[solicitud.estado]}</p>
            {solicitud.estado === 'PENDIENTE' ? <Resolver pagoId={solicitud.pagoId} /> : <p className="text-sm text-muted">{solicitud.resolucion}</p>}
          </li>)}
        </ul>}
      </section>
    </>}
  </div>
}

function Resolver({ pagoId }: { pagoId: string }) {
  const [abierto, abrir] = useState(false)
  const cache = useQueryClient()
  const cambio = useMutation({ mutationFn: (datos: ResolucionCancelacion) => convocatorias.resolver(pagoId, datos),
    onSuccess: () => cache.invalidateQueries({ queryKey: clave }) })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const estado = datos.get('estado') === 'ATENDIDA' ? 'ATENDIDA' : 'RECHAZADA'
    cambio.mutate({ estado, resolucion: String(datos.get('resolucion') ?? '').trim() })
  }
  return abierto ? <form onSubmit={enviar} className="max-w-115 space-y-3 pt-2">
    <Campo etiqueta="Resultado"><Selector name="estado"><option value="ATENDIDA">Atendida</option><option value="RECHAZADA">Rechazada</option></Selector></Campo>
    <Campo etiqueta="Referencia o motivo" obligatorio><Entrada name="resolucion" required maxLength={1000} /></Campo>
    {cambio.error && <Aviso tipo="error" titulo="Solicitud sin actualizar">{mensajeDeError(cambio.error, 'No pudimos guardar el resultado.')}</Aviso>}
    <Boton type="submit" cargando={cambio.isPending}>Guardar resultado</Boton>
  </form> : <Boton variante="secundario" onClick={() => abrir(true)}>Registrar resultado</Boton>
}
