import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useRutaClases } from '@/auth/useRutaClases'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Dialogo } from '@/components/ui/Dialogo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Segmentado } from '@/components/ui/Segmentado'
import { mensajeDeError } from '@/lib/api'
import { fechaConAnio, horaCorta, rangoHorario } from '@/lib/formato'
import {
  asistenciaSesion, ETIQUETA_ESTADO, ETIQUETA_MEDIO,
  type AsistenciaSesion, type CambioAsistencia, type EstadoSesion, type RegistroSesion,
} from '@/servicios/asistenciaSesion'
import { useClase } from '@/servicios/clases'
import { DialogoCambio, DialogoHistorial } from './DialogosAsistencia'
import { OPCIONES_ESTADO, TONO_ESTADO } from './estados'
import { MenuDescarga } from './MenuDescarga'

const th = 'px-3 py-2.5 text-left text-xs font-medium text-brand-ink'
const td = 'px-3 py-2.5 text-sm text-ink max-sm:p-0'
// En celular (Figma 14/12) cada fila se muestra como una tarjeta; los roles conservan la tabla.
const marco = 'sm:overflow-x-auto sm:rounded-xl sm:border sm:border-line sm:bg-white'
const tabla = 'w-full max-sm:block sm:min-w-180'
const cabecera = 'bg-brand-soft max-sm:sr-only'
const cuerpo = 'sm:divide-y sm:divide-line max-sm:flex max-sm:flex-col max-sm:gap-3'
const tarjeta = 'max-sm:flex max-sm:flex-col max-sm:items-start max-sm:gap-1.5 max-sm:rounded-xl max-sm:border max-sm:border-line max-sm:bg-white max-sm:p-4'
const enlace = 'font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:text-muted-3'

const textoConexion = ({ conexion }: RegistroSesion) => !conexion ? 'No ingresó'
  : conexion.salida ? `${horaCorta(conexion.entrada)} – ${horaCorta(conexion.salida)}` : horaCorta(conexion.entrada)

function Resumen({ registros }: { registros: RegistroSesion[] }) {
  const cuantos = (estado: EstadoSesion) => registros.filter(r => r.estado === estado).length
  const cifras = [['Inscritos', registros.length], ['Presentes', cuantos('PRESENTE')], ['Ausentes', cuantos('AUSENTE')], ['Justificadas', cuantos('JUSTIFICADA')]] as const
  return (
    <dl className="grid grid-cols-4 gap-2 sm:gap-3">
      {cifras.map(([titulo, valor]) => (
        <div key={titulo} className="min-w-0 rounded-xl border border-line bg-white px-2 py-2.5 sm:px-4 sm:py-3.5">
          <dt className="truncate text-[11px] font-medium text-muted sm:text-xs">{titulo}</dt>
          <dd className="font-serif text-xl font-bold text-ink">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}

function TablaAutomatica({ registros, puedeEditar, onCambiar, onHistorial }: {
  registros: RegistroSesion[]
  puedeEditar: boolean
  onCambiar: (registro: RegistroSesion) => void
  onHistorial: (registro: RegistroSesion) => void
}) {
  return (
    <div className={marco}>
      <table role="table" className={tabla}>
        <thead className={cabecera}><tr>
          {['Colegiado', 'Conexión a la sala', 'Estado', 'Medio', 'Acciones'].map(titulo => <th key={titulo} scope="col" className={th}>{titulo}</th>)}
        </tr></thead>
        <tbody className={cuerpo}>{registros.map(r => (
          <tr role="row" key={r.participante.id} className={tarjeta}>
            <th scope="row" className={`${td} text-left font-normal max-sm:font-medium`}>{r.participante.nombre}</th>
            <td role="cell" className={`${td} max-sm:text-xs max-sm:text-muted`}><span className="sm:hidden">Conexión: </span>{textoConexion(r)}</td>
            <td role="cell" className={td}>
              <Etiqueta tono={TONO_ESTADO[r.estado]}>{ETIQUETA_ESTADO[r.estado]}</Etiqueta>
              {r.corregida && <span className="mt-1 block text-xs max-sm:ml-2 max-sm:inline font-medium text-warning">Corregida</span>}
            </td>
            <td role="cell" className={`${td} max-sm:hidden`}>{r.medio ? ETIQUETA_MEDIO[r.medio] : '—'}</td>
            <td role="cell" className={`${td} whitespace-nowrap`}>
              <button type="button" disabled={!puedeEditar} onClick={() => onCambiar(r)} className={enlace} aria-label={`Cambiar la asistencia de ${r.participante.nombre}`}>Cambiar</button>
              {' · '}
              <button type="button" onClick={() => onHistorial(r)} className={enlace} aria-label={`Historial de ${r.participante.nombre}`}>Historial</button>
            </td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

/** Registro manual: se marca cada inscrito y se guarda todo junto. */
function TablaManual({ registros, puedeEditar, guardando, onGuardar }: {
  registros: RegistroSesion[]
  puedeEditar: boolean
  guardando: boolean
  onGuardar: (marcas: { participanteId: string; estado: EstadoSesion }[], alGuardar: () => void) => void
}) {
  const [marcas, cambiarMarcas] = useState<Record<string, EstadoSesion>>({})
  const [porConfirmar, cambiarPorConfirmar] = useState<RegistroSesion | null>(null)
  const cancelar = useCallback(() => cambiarPorConfirmar(null), [])
  const marcar = (id: string, estado: EstadoSesion) => cambiarMarcas(previas => ({ ...previas, [id]: estado }))
  const pendientes = registros.flatMap(r => {
    const estado = marcas[r.participante.id]
    return estado && estado !== r.estado ? [{ participanteId: r.participante.id, estado }] : []
  })

  return <>
    <div className={marco}>
      <table role="table" className={tabla}>
        <thead className={cabecera}><tr>
          {['Colegiado', 'Conexión a la sala', 'Estado', 'Registro'].map(titulo => <th key={titulo} scope="col" className={th}>{titulo}</th>)}
        </tr></thead>
        <tbody className={cuerpo}>{registros.map(r => (
          <tr role="row" key={r.participante.id} className={tarjeta}>
            <th scope="row" className={`${td} text-left font-normal max-sm:font-medium`}>{r.participante.nombre}</th>
            <td role="cell" className={`${td} max-sm:text-xs max-sm:text-muted`}><span className="sm:hidden">Conexión: </span>{textoConexion(r)}</td>
            <td role="cell" className={td}>
              <Segmentado etiqueta={`Estado de ${r.participante.nombre}`} valor={marcas[r.participante.id] ?? r.estado} opciones={OPCIONES_ESTADO} deshabilitado={!puedeEditar}
                onCambiar={estado => estado === 'PRESENTE' && !r.conexion && r.estado !== 'PRESENTE' ? cambiarPorConfirmar(r) : marcar(r.participante.id, estado)} />
            </td>
            <td role="cell" className={`${td} max-sm:hidden`}>Manual</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    <div className="flex justify-end">
      <Boton cargando={guardando} disabled={!puedeEditar || pendientes.length === 0} onClick={() => onGuardar(pendientes, () => cambiarMarcas({}))}>
        Guardar asistencia
      </Boton>
    </div>
    <Dialogo abierto={porConfirmar !== null} onCerrar={cancelar} titulo="¿Marcar como Presente?" acciones={<>
      <Boton onClick={() => { marcar(porConfirmar!.participante.id, 'PRESENTE'); cancelar() }}>Sí, marcar Presente</Boton>
      <Boton variante="secundario" onClick={cancelar} data-autofocus>Cancelar</Boton>
    </>}>
      <p className="text-sm text-ink">{porConfirmar?.participante.nombre} no ingresó a la sala ni marcó el QR.</p>
      <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">El caso quedará resaltado para que el administrador lo revise.</p>
    </Dialogo>
  </>
}

/** Sin inscritos no hay nada que registrar ni descargar. */
function SinInscritos({ detalle }: { detalle: string | null }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-white px-6 py-12 text-center">
      <h2 className="text-base font-semibold text-ink">Esta clase aún no tiene agremiados inscritos</h2>
      <p className="max-w-100 text-sm text-muted">Todavía no hay asistencia registrada para descargar.</p>
      {detalle && <Link to={detalle} className="inline-flex h-10 items-center rounded-lg border border-line px-5 text-sm font-medium text-ink hover:bg-surface-2">
        Ir a inscribir agremiados
      </Link>}
    </div>
  )
}

/** Figma 14/12 · «Asistencia de la sesión» del instructor y del administrador. */
export function AsistenciaSesionPagina() {
  const rutaClases = useRutaClases()
  const { id = '' } = useParams()
  const cache = useQueryClient()
  const clave = ['clases', id, 'asistenciaSesion']
  const clase = useClase(id)
  const consulta = useQuery({ queryKey: clave, queryFn: () => asistenciaSesion.obtener(id), refetchInterval: 10_000 })
  const [editado, cambiarEditado] = useState<RegistroSesion | null>(null)
  const [visto, cambiarVisto] = useState<RegistroSesion | null>(null)
  const cerrarHistorial = useCallback(() => cambiarVisto(null), [])

  function actualizar(datos: AsistenciaSesion) {
    cache.setQueryData(clave, datos)
    void cache.invalidateQueries({ queryKey: ['clases', id, 'historialAsistencia'] })
  }
  const avisar = (error: unknown) => { toast.error(mensajeDeError(error, 'No pudimos guardar la asistencia.')) }
  const modo = useMutation({ mutationFn: (valor: AsistenciaSesion['modo']) => asistenciaSesion.cambiarModo(id, valor), onSuccess: actualizar, onError: avisar })
  const manual = useMutation({ mutationFn: (marcas: { participanteId: string; estado: EstadoSesion }[]) => asistenciaSesion.guardarManual(id, marcas), onSuccess: actualizar, onError: avisar })
  const correccion = useMutation({
    mutationFn: (cambio: CambioAsistencia) => asistenciaSesion.corregir(id, editado!.participante.id, cambio),
    onSuccess: datos => { actualizar(datos); cambiarEditado(null); toast.success('Cambio guardado.') },
  })
  const { reset } = correccion
  const cerrarCambio = useCallback(() => { cambiarEditado(null); reset() }, [reset])

  if (consulta.isPending) return <Cargando texto="Cargando asistencia…" />
  if (consulta.isError) return <div className="mx-auto max-w-240 px-4 py-6">
    <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar la asistencia.')} onReintentar={consulta.refetch} />
  </div>
  const { registros, puedeEditar, motivoBloqueo, modo: modoActual } = consulta.data

  return (
    <div className="mx-auto flex max-w-300 flex-col gap-5 px-4 py-8 sm:px-12">
      <EnlaceVolver to={rutaClases === '/instructor/clases' ? rutaClases : `${rutaClases}/${id}`}>
        {rutaClases === '/instructor/clases' ? 'Volver a mis clases' : 'Volver al detalle de la clase'}
      </EnlaceVolver>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink">Asistencia de la sesión</h1>
          {clase.data && <p className="text-sm text-muted">
            {clase.data.curso ? `${clase.data.curso.titulo} · ` : ''}{clase.data.nombre} · {fechaConAnio(clase.data.fecha)}, {rangoHorario(clase.data.horaInicio, clase.data.horaFin)}
          </p>}
        </div>
        {registros.length > 0 && <MenuDescarga nombre={`asistencia-${id}`} que="Asistencia" descargar={formato => asistenciaSesion.descargarSesion(id, formato)} />}
      </header>

      <section className="flex flex-col gap-2 rounded-xl border border-line bg-white px-4 py-3.5">
        <h2 className="text-base font-medium text-ink">Registro de asistencia</h2>
        <Segmentado etiqueta="Registro de asistencia" valor={modoActual} deshabilitado={!puedeEditar || modo.isPending} onCambiar={valor => modo.mutate(valor)}
          opciones={[{ valor: 'AUTOMATICA', texto: 'Automática' }, { valor: 'MANUAL', texto: 'Manual' }]} />
        <p className="text-xs text-muted">{modoActual === 'AUTOMATICA'
          ? 'Se registra sola con la sala virtual o el QR. Para cambiar un estado se pide el motivo.'
          : 'Marca a cada inscrito. La conexión a la sala es solo una referencia.'}</p>
      </section>

      {motivoBloqueo && <Aviso tipo="advertencia" titulo="Asistencia bloqueada">{motivoBloqueo}</Aviso>}
      <Resumen registros={registros} />

      {registros.length === 0
        ? rutaClases === '/instructor/clases'
          ? <p className="rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning">No hay inscritos todavía, así que no se genera ningún archivo.</p>
          : <SinInscritos detalle={`${rutaClases}/${id}`} />
        : modoActual === 'AUTOMATICA'
          ? <TablaAutomatica registros={registros} puedeEditar={puedeEditar} onCambiar={cambiarEditado} onHistorial={cambiarVisto} />
          : <TablaManual registros={registros} puedeEditar={puedeEditar} guardando={manual.isPending}
              onGuardar={(marcas, alGuardar) => manual.mutate(marcas, { onSuccess: alGuardar })} />}

      <p className="text-xs text-muted">Puedes corregir hasta 48 horas después de la sesión; luego solo el administrador. Con las constancias emitidas ya no se cambia.</p>

      {editado && <DialogoCambio registro={editado} onCerrar={cerrarCambio} onGuardar={correccion.mutate} guardando={correccion.isPending} error={correccion.error} />}
      {visto && <DialogoHistorial claseId={id} registro={visto} sesion={clase.data?.nombre ?? 'Sesión'} onCerrar={cerrarHistorial} />}
    </div>
  )
}
