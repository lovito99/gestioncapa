import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAuth } from '@/auth/useAuth'
import { Boton } from '@/components/ui/Boton'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { esApiError, mensajeDeError } from '@/lib/api'
import { notaVigesimal } from '@/lib/formato'
import { cursos } from '@/servicios/cursos'
import { reportes, type FilaReporte, type FiltrosReportes, type FormatoReporte } from '@/servicios/reportes'

const filtroInicial = { cursoId: '', desde: '', hasta: '' }
const formatoNumero = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })
const formatoSoles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
const campo = 'h-10 w-full rounded-lg border border-line-2 bg-white px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-brand'
const estados: Record<string, string> = {
  EN_CURSO: 'En curso', TERMINADO: 'Terminado', PENDIENTE_PAGO: 'Pendiente de pago', CANCELADA: 'Cancelada',
  SIN_INSCRIPCION: 'Sin inscripción al curso',
}

function TablaParticipantes({ filas }: { filas: FilaReporte[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line focus-visible:outline-brand" tabIndex={0} role="region" aria-label="Detalle por participante">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="bg-surface-2 text-ink">
          <tr>
            {['Participante', 'Inscripción', 'Asistencia', 'Evaluación', 'Pagos', 'Certificados'].map(titulo => (
              <th key={titulo} scope="col" className="px-4 py-3 font-semibold">{titulo}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line bg-white text-ink-2">
          {filas.map(fila => (
            <tr key={fila.usuarioId}>
              <th scope="row" className="px-4 py-3 font-medium text-ink">
                {fila.nombre}
                <span className="block font-normal text-muted">DNI {fila.dniEnmascarado ?? 'sin registrar'}</span>
              </th>
              <td className="px-4 py-3">{estados[fila.estado] ?? fila.estado}{fila.inscritoEn && <span className="block text-muted">{fila.inscritoEn}</span>}</td>
              <td className="px-4 py-3">{fila.sesiones ? `${fila.presentes} / ${fila.sesiones}` : 'Sin sesiones'}</td>
              <td className="px-4 py-3">
                {fila.nota === null ? 'Sin evaluación' : notaVigesimal(fila.nota)}
                {fila.aprobado !== null && <span className="block text-muted">{fila.aprobado ? 'Aprobado' : 'No aprobado'}</span>}
              </td>
              <td className="px-4 py-3">
                {fila.pagos} confirmados · {formatoSoles.format(fila.importePagadoCentimos / 100)}
                <span className="block text-muted">{fila.pendientes} pendientes</span>
              </td>
              <td className="px-4 py-3">{fila.certificados}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ReportesPagina() {
  const actorId = useAuth().usuario?.id
  const [borrador, setBorrador] = useState<FiltrosReportes>(filtroInicial)
  const [filtros, setFiltros] = useState<FiltrosReportes>(filtroInicial)
  const [pagina, setPagina] = useState(1)
  const [errorFechas, setErrorFechas] = useState('')
  const [descarga, setDescarga] = useState<FormatoReporte | null>(null)
  const [errorDescarga, setErrorDescarga] = useState('')
  const listaCursos = useQuery({ queryKey: ['reportes', actorId, 'cursos'], queryFn: () => cursos.listar() })
  const indicadores = useQuery({
    queryKey: ['reportes', actorId, 'indicadores', filtros],
    queryFn: ({ signal }) => reportes.indicadores(filtros, signal),
  })
  const reporte = useQuery({
    queryKey: ['reportes', actorId, 'detalle', filtros, pagina],
    queryFn: ({ signal }) => reportes.curso(filtros, pagina, signal),
    enabled: Boolean(filtros.cursoId),
    gcTime: 0,
    placeholderData: (anterior, consulta) => consulta?.queryKey[3] === filtros ? anterior : undefined,
  })

  function aplicar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (borrador.desde && borrador.hasta && borrador.desde > borrador.hasta) {
      setErrorFechas('La fecha final debe ser igual o posterior a la inicial.')
      return
    }
    setErrorFechas('')
    setErrorDescarga('')
    setPagina(1)
    setFiltros(borrador)
  }

  async function descargar(formato: FormatoReporte) {
    setDescarga(formato)
    setErrorDescarga('')
    try {
      await reportes.exportar(filtros, formato)
    } catch (error) {
      setErrorDescarga(esApiError(error) && error.status === 422
        ? 'Acota el periodo y vuelve a intentar la descarga.'
        : mensajeDeError(error, 'No se pudo descargar el reporte.'))
    } finally {
      setDescarga(null)
    }
  }

  const datos = indicadores.data
  const detalle = reporte.data
  const paginas = detalle ? Math.max(1, Math.ceil(detalle.totales.filas / detalle.limite)) : 1
  const listo = indicadores.isSuccess && (!filtros.cursoId || reporte.isSuccess)

  return (
    <main className="mx-auto flex w-full max-w-300 flex-col gap-6 px-4 py-8 sm:px-8">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Reportes</h1>
        <p className="mt-1 text-sm text-muted">Indicadores de capacitación y detalle por curso</p>
      </div>
      <form onSubmit={aplicar} className="rounded-xl border border-line bg-white p-4 sm:p-5" aria-label="Filtros del reporte">
        <div className="grid items-end gap-4 md:grid-cols-[minmax(180px,2fr)_1fr_1fr_auto]">
          <div className="grid gap-1.5">
            <label htmlFor="cursoReporte" className="text-sm font-medium text-ink">Curso</label>
            <select id="cursoReporte" className={campo} value={borrador.cursoId} onChange={event => setBorrador({ ...borrador, cursoId: event.target.value })}>
              <option value="">{listaCursos.isPending ? 'Cargando cursos…' : 'Todos los cursos'}</option>
              {listaCursos.data?.map(curso => <option key={curso.id} value={curso.id}>{curso.titulo}</option>)}
            </select>
          </div>
          <label className="grid gap-1.5 text-sm font-medium text-ink">
            Desde
            <input className={campo} type="date" value={borrador.desde} onChange={event => setBorrador({ ...borrador, desde: event.target.value })} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-ink">
            Hasta
            <input className={campo} type="date" value={borrador.hasta} onChange={event => setBorrador({ ...borrador, hasta: event.target.value })} />
          </label>
          <Boton type="submit" disabled={Boolean(descarga)}>Aplicar filtros</Boton>
        </div>
        {listaCursos.isError && <ErrorCarga mensaje="No se pudo cargar la lista de cursos." onReintentar={listaCursos.refetch} />}
        {errorFechas && <p className="mt-3 text-sm text-danger" role="alert">{errorFechas}</p>}
      </form>

      <section aria-labelledby="indicadoresReporte" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="indicadoresReporte" className="text-lg font-semibold text-ink">Indicadores</h2>
            <p className="text-sm text-muted">
              {detalle?.curso.titulo ?? (filtros.cursoId ? listaCursos.data?.find(curso => curso.id === filtros.cursoId)?.titulo : 'Todos los cursos')}
              {' · '}{filtros.desde || filtros.hasta ? `${filtros.desde || 'Sin inicio'} a ${filtros.hasta || 'Sin fin'} (Lima)` : 'Todo el periodo'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Exportación">
            <Boton variante="secundario" disabled={!listo || Boolean(descarga)} cargando={descarga === 'pdf'} onClick={() => void descargar('pdf')}><Download className="size-4" aria-hidden /> PDF</Boton>
            <Boton variante="secundario" disabled={!listo || Boolean(descarga)} cargando={descarga === 'xlsx'} onClick={() => void descargar('xlsx')}><Download className="size-4" aria-hidden /> Excel</Boton>
          </div>
        </div>
        {errorDescarga && <p className="text-sm text-danger" role="alert">{errorDescarga}</p>}
        {indicadores.isPending && <Cargando texto="Consultando indicadores…" />}
        {indicadores.isError && <ErrorCarga mensaje={mensajeDeError(indicadores.error, 'No se pudieron consultar los indicadores.')} onReintentar={indicadores.refetch} />}
        {datos && (
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              ['Horas dictadas', `${formatoNumero.format(datos.horasDictadas)} h`, 'Sesiones terminadas'],
              ['Certificados válidos', formatoNumero.format(datos.certificados), 'Emitidos en el periodo'],
              ['Asistencia', datos.porcentajeAsistencia === null ? '—' : `${formatoNumero.format(datos.porcentajeAsistencia)} %`,
                datos.oportunidades ? `${datos.presentes} de ${datos.oportunidades} asistencias posibles` : 'Sin sesiones con inscritos'],
            ].map(([etiqueta, valor, leyenda]) => (
              <div key={etiqueta} className="rounded-xl border border-line bg-white p-4">
                <dt className="text-sm font-medium text-muted">{etiqueta}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{valor}</dd>
                <dd className="mt-1 text-xs text-muted">{leyenda}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {filtros.cursoId && (
        <section aria-labelledby="detalleReporte" className="space-y-3">
          <h2 id="detalleReporte" className="text-lg font-semibold text-ink">Detalle del curso</h2>
          {reporte.isPending && <Cargando texto="Consultando participantes…" />}
          {reporte.isError && <ErrorCarga mensaje={mensajeDeError(reporte.error, 'No se pudo consultar el reporte del curso.')} onReintentar={reporte.refetch} />}
          {detalle && (
            <>
              <p className="text-sm text-muted">
                {detalle.totales.inscripciones} inscripciones registradas · {detalle.totales.aprobados} aprobados · {detalle.totales.pagos} pagos confirmados · {formatoSoles.format(detalle.totales.importePagadoCentimos / 100)} cobrados
              </p>
              {detalle.items.length > 0 ? <TablaParticipantes filas={detalle.items} /> :
                <p className="rounded-lg border border-line bg-white p-4 text-sm text-muted">No hay participantes en esta página para los filtros aplicados.</p>}
              {detalle.totales.filas > 0 && (
                <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Paginación de participantes">
                  <p className="text-sm text-muted" aria-live="polite">Página {detalle.pagina} de {paginas} · {detalle.totales.filas} participantes</p>
                  <div className="flex gap-2">
                    <Boton variante="secundario" disabled={reporte.isPlaceholderData || pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</Boton>
                    <Boton variante="secundario" disabled={reporte.isPlaceholderData || pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</Boton>
                  </div>
                </nav>
              )}
            </>
          )}
        </section>
      )}
    </main>
  )
}
