import { textoGrado } from '@/lib/academico'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '@/auth/useAuth'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { esApiError, mensajeDeError } from '@/lib/api'
import { notaVigesimal } from '@/lib/formato'
import { capacidades } from '@/lib/capacidades'
import { ReporteSesiones } from '@/paginas/asistenciaSesion/ReporteSesiones'
import { cn } from '@/lib/cn'
import { cursos } from '@/servicios/cursos'
import { sedes } from '@/servicios/sedes'
import { reportes, type FilaReporte, type FiltrosReportes, type FormatoReporte } from '@/servicios/reportes'

const filtroInicial = { cursoId: '', desde: '', hasta: '' }
const formatoNumero = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })
const formatoSoles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
const estados: Record<string, string> = {
  EN_CURSO: 'En curso', TERMINADO: 'Terminado', PENDIENTE_PAGO: 'Pendiente de pago', CANCELADA: 'Cancelada',
  SIN_INSCRIPCION: 'Sin inscripción al curso',
}

const PESTANAS = ['Inscritos', 'Asistencia', 'Pagos', 'Certificados'] as const
type Pestana = (typeof PESTANAS)[number]
type Columna = [titulo: string, celda: (fila: FilaReporte) => ReactNode]

const porcentaje = (fila: FilaReporte) => fila.sesiones ? `${Math.round(fila.presentes / fila.sesiones * 100)} %` : '—'

function estadoPago(fila: FilaReporte) {
  if (fila.pendientes) return <Etiqueta tono="advertencia">Pendiente</Etiqueta>
  return fila.pagos ? <Etiqueta tono="exito">Confirmado</Etiqueta> : <span className="text-muted">Sin pagos</span>
}

const academicas: Columna[] = capacidades.datosAcademicos ? [
  ['Especialidad', fila => fila.especialidad ?? '—'],
  ['Grado académico', fila => textoGrado(fila.gradoAcademico) ?? '—'],
] : []

const COLUMNAS: Record<Pestana, Columna[]> = {
  Inscritos: [
    ...academicas,
    ['Inscripción', fila => <>{estados[fila.estado] ?? fila.estado}{fila.inscritoEn && <span className="block text-muted">{fila.inscritoEn}</span>}</>],
    ['Asistencia', porcentaje],
    ['Pago', estadoPago],
  ],
  Asistencia: [
    ['Sesiones', fila => fila.sesiones ? `${fila.presentes} de ${fila.sesiones}` : 'Sin sesiones'],
    ['Asistencia', porcentaje],
    ['Evaluación', fila => fila.nota === null ? 'Sin evaluación' : notaVigesimal(fila.nota)],
    ['Resultado', fila => fila.aprobado === null ? <span className="text-muted">Sin resultado</span> :
      <Etiqueta tono={fila.aprobado ? 'exito' : 'peligro'}>{fila.aprobado ? 'Aprobado' : 'No cumple'}</Etiqueta>],
  ],
  Pagos: [
    ['Confirmados', fila => fila.pagos],
    ['Monto', fila => formatoSoles.format(fila.importePagadoCentimos / 100)],
    ['Estado', estadoPago],
  ],
  Certificados: [
    ['Certificados válidos', fila => fila.certificados],
    ['Estado', fila => <Etiqueta tono={fila.certificados ? 'exito' : 'neutro'}>{fila.certificados ? 'Emitido' : 'No emitido'}</Etiqueta>],
  ],
}

function TablaParticipantes({ filas, pestana }: { filas: FilaReporte[]; pestana: Pestana }) {
  const columnas = COLUMNAS[pestana]
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-white focus-visible:outline-brand" tabIndex={0} role="region" aria-label="Detalle por participante">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-line text-xs text-muted uppercase">
          <tr>
            {['Nombre', 'DNI', ...columnas.map(([titulo]) => titulo)].map(titulo => (
              <th key={titulo} scope="col" className="px-4 py-3 font-medium">{titulo}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line text-ink-2">
          {filas.map(fila => (
            <tr key={fila.usuarioId}>
              <th scope="row" className="px-4 py-3 font-medium text-ink">{fila.nombre}</th>
              <td className="px-4 py-3 text-muted">{fila.dniEnmascarado ?? 'Sin registrar'}</td>
              {columnas.map(([titulo, celda]) => <td key={titulo} className="px-4 py-3">{celda(fila)}</td>)}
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
  const [pestana, setPestana] = useState<Pestana>('Inscritos')
  const [errorFechas, setErrorFechas] = useState('')
  const [descarga, setDescarga] = useState<FormatoReporte | null>(null)
  const [errorDescarga, setErrorDescarga] = useState('')
  const listaCursos = useQuery({ queryKey: ['reportes', actorId, 'cursos'], queryFn: () => cursos.listar() })
  const listaSedes = useQuery({ queryKey: ['sedes'], queryFn: sedes.listar, enabled: capacidades.sedes })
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
  const sinDatos = Boolean(filtros.cursoId) && detalle?.totales.filas === 0
  const listo = indicadores.isSuccess && (!filtros.cursoId || (reporte.isSuccess && !sinDatos))
  const desde = detalle ? (detalle.pagina - 1) * detalle.limite + 1 : 0
  const tituloCurso = detalle?.curso.titulo ?? (filtros.cursoId ? listaCursos.data?.find(curso => curso.id === filtros.cursoId)?.titulo : 'Todos los cursos')
  const enlacePagina = 'min-h-10 rounded font-semibold text-brand hover:underline disabled:font-normal disabled:text-muted disabled:no-underline'

  return (
    <main className="mx-auto flex w-full max-w-300 flex-col gap-6 px-4 py-8 sm:px-8">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Reportes</h1>
        <p className="mt-1 text-sm text-muted">Consulta por curso y periodo.</p>
      </div>
      <form onSubmit={aplicar} className="rounded-xl border border-line bg-white p-4 sm:p-5" aria-label="Filtros del reporte">
        <h2 className="mb-3 font-serif text-xl font-bold text-ink">Filtros</h2>
        <div className="grid items-end gap-4 md:grid-cols-[minmax(180px,2fr)_1fr_1fr_auto]">
          <Campo etiqueta="Curso">
            <Selector value={borrador.cursoId} onChange={event => setBorrador({ ...borrador, cursoId: event.target.value })}>
              <option value="">{listaCursos.isPending ? 'Cargando cursos…' : 'Todos los cursos'}</option>
              {listaCursos.data?.map(curso => <option key={curso.id} value={curso.id}>{curso.titulo}</option>)}
            </Selector>
          </Campo>
          <Campo etiqueta="Desde">
            <Entrada type="date" value={borrador.desde} onChange={event => setBorrador({ ...borrador, desde: event.target.value })} />
          </Campo>
          <Campo etiqueta="Hasta">
            <Entrada type="date" value={borrador.hasta} onChange={event => setBorrador({ ...borrador, hasta: event.target.value })} />
          </Campo>
          <Boton type="submit" disabled={Boolean(descarga)}>Aplicar filtros</Boton>
        </div>
        {capacidades.sedes && <Campo etiqueta="Sede" className="mt-4 max-w-100">
          <Selector value={borrador.sedeId ?? ''} onChange={event => setBorrador({ ...borrador, sedeId: event.target.value })}>
            <option value="">Todas las sedes</option>
            {listaSedes.data?.map(sede => <option key={sede.id} value={sede.id}>{sede.nombre}</option>)}
          </Selector>
        </Campo>}
        {listaCursos.isError && <ErrorCarga mensaje="No se pudo cargar la lista de cursos." onReintentar={listaCursos.refetch} />}
        {errorFechas && <p className="mt-3 text-sm text-danger" role="alert">{errorFechas}</p>}
      </form>

      <section aria-label="Indicadores" className="space-y-3">
        <p className="text-sm text-muted">
          {tituloCurso}{' · '}{filtros.desde || filtros.hasta ? `${filtros.desde || 'Sin inicio'} a ${filtros.hasta || 'Sin fin'} (Lima)` : 'Todo el periodo'}
        </p>
        {indicadores.isPending && <Cargando texto="Consultando indicadores…" />}
        {indicadores.isError && <ErrorCarga mensaje={mensajeDeError(indicadores.error, 'No se pudieron consultar los indicadores.')} onReintentar={indicadores.refetch} />}
        {datos && (
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Horas dictadas', `${formatoNumero.format(datos.horasDictadas)} h`, 'Sesiones terminadas'],
              ['Certificados válidos', formatoNumero.format(datos.certificados), 'Emitidos en el periodo'],
              ['Asistencia', datos.porcentajeAsistencia === null ? '—' : `${formatoNumero.format(datos.porcentajeAsistencia)} %`,
                datos.oportunidades ? `${datos.presentes} de ${datos.oportunidades} asistencias posibles` : 'Sin sesiones con inscritos'],
              ['Aprobados', detalle ? formatoNumero.format(detalle.totales.aprobados) : '—', detalle ? 'En el curso elegido' : 'Elige un curso'],
            ].map(([etiqueta, valor, leyenda]) => (
              <div key={etiqueta} className="rounded-xl border border-line bg-white p-4">
                <dt className="text-sm text-muted">{etiqueta}</dt>
                <dd className="mt-1 font-serif text-2xl font-bold tabular-nums text-brand">{valor}</dd>
                <dd className="mt-1 text-xs text-muted">{leyenda}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {sinDatos && <Aviso titulo="No hay datos con estos filtros">Cambia el curso o el periodo.</Aviso>}

      {filtros.cursoId && !sinDatos && (
        <section aria-label="Detalle del curso" className="space-y-3">
          <div role="group" aria-label="Vista del detalle" className="flex gap-1 overflow-x-auto border-b border-line">
            {PESTANAS.map(nombre => <button key={nombre} type="button" aria-pressed={pestana === nombre} onClick={() => setPestana(nombre)}
              className={cn('min-h-11 border-b-2 px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand',
                pestana === nombre ? 'border-brand font-semibold text-brand' : 'border-transparent text-muted hover:text-ink')}>{nombre}</button>)}
          </div>
          {reporte.isPending && <Cargando texto="Consultando participantes…" />}
          {reporte.isError && <ErrorCarga mensaje={mensajeDeError(reporte.error, 'No se pudo consultar el reporte del curso.')} onReintentar={reporte.refetch} />}
          {detalle && (
            <>
              <p className="text-sm text-muted">
                {detalle.totales.inscripciones} inscripciones registradas · {detalle.totales.aprobados} aprobados · {detalle.totales.pagos} pagos confirmados · {formatoSoles.format(detalle.totales.importePagadoCentimos / 100)} cobrados
              </p>
              {detalle.items.length > 0 ? <TablaParticipantes filas={detalle.items} pestana={pestana} /> :
                <p className="rounded-lg border border-line bg-white p-4 text-sm text-muted">No hay participantes en esta página para los filtros aplicados.</p>}
              {detalle.totales.filas > 0 && (
                <nav className="flex flex-wrap items-center gap-4 text-sm" aria-label="Paginación de participantes">
                  <p className="text-muted" aria-live="polite">{desde} – {desde + detalle.items.length - 1} de {detalle.totales.filas} · Página {detalle.pagina} de {paginas}</p>
                  <button type="button" className={enlacePagina} disabled={reporte.isPlaceholderData || pagina <= 1} onClick={() => setPagina(pagina - 1)}>← Anterior</button>
                  <button type="button" className={enlacePagina} disabled={reporte.isPlaceholderData || pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente →</button>
                </nav>
              )}
            </>
          )}
        </section>
      )}

      {capacidades.asistenciaSesion && <ReporteSesiones />}

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end" role="group" aria-label="Exportación">
        <Boton variante="secundario" className="text-brand ring-brand" disabled={!listo || Boolean(descarga)} cargando={descarga === 'xlsx'} onClick={() => void descargar('xlsx')}><Download className="size-4" aria-hidden /> Excel</Boton>
        <Boton disabled={!listo || Boolean(descarga)} cargando={descarga === 'pdf'} onClick={() => void descargar('pdf')}><Download className="size-4" aria-hidden /> PDF</Boton>
      </div>
      {errorDescarga && <p className="text-sm text-danger sm:text-right" role="alert">{errorDescarga}</p>}
    </main>
  )
}
