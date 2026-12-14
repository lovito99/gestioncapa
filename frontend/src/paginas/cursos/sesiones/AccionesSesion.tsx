import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Entrada } from '@/components/ui/Entrada'
import { ApiError, mensajeDeError } from '@/lib/api'
import { fechaConAnio, rangoHorario } from '@/lib/formato'
import { useCambiarSesion } from '@/servicios/clases'
import type { Clase } from '@/types/api'

type Sesion = Pick<Clase, 'id' | 'nombre' | 'fecha' | 'horaInicio' | 'horaFin' | 'lugar'>
type Accion = 'reprogramar' | 'cancelar'

export function AccionesSesion({ sesion }: { sesion: Sesion }) {
  const [accion, elegir] = useState<Accion | null>(null)
  const cerrar = useCallback(() => elegir(null), [])
  return (
    <div className="flex flex-wrap gap-x-4 text-sm font-semibold">
      <button type="button" className="min-h-10 text-brand hover:underline" onClick={() => elegir('reprogramar')}>Reprogramar</button>
      <button type="button" className="min-h-10 text-danger-strong hover:underline" onClick={() => elegir('cancelar')}>Cancelar sesión</button>
      {accion && <DialogoCambioSesion sesion={sesion} accion={accion} cerrar={cerrar} />}
    </div>
  )
}

type Props = { sesion: Sesion; accion: Accion; cerrar: () => void; clase?: Clase }

export function DialogoCambioSesion({ sesion, accion, cerrar, clase }: Props) {
  const cambio = useCambiarSesion()
  const [motivo, cambiarMotivo] = useState('')
  const [fecha, cambiarFecha] = useState(sesion.fecha)
  const [horaInicio, cambiarInicio] = useState(sesion.horaInicio)
  const [horaFin, cambiarFin] = useState(sesion.horaFin)
  const cancelar = accion === 'cancelar'
  const mismoHorario = fecha === sesion.fecha && horaInicio === sesion.horaInicio && horaFin === sesion.horaFin
  const invalido = cancelar ? !motivo.trim() : !fecha || !horaInicio || !horaFin || horaFin <= horaInicio || mismoHorario
  const error = cambio.error instanceof ApiError ? Object.values(cambio.error.fields)[0] : undefined
  const confirmar = () => {
    if (invalido || cambio.isPending) return
    const datos = cancelar ? { motivo: motivo.trim() } : { fecha, horaInicio, horaFin }
    cambio.mutate({ id: sesion.id, datos }, { onSuccess: () => {
      toast.success(`«${sesion.nombre}» quedó ${cancelar ? 'cancelada' : 'reprogramada'}.`)
      cerrar()
    } })
  }
  const titulo = clase ? '¿Cancelar esta clase?' : cancelar ? 'Cancelar sesión' : 'Reprogramar sesión'
  return (
    <Dialogo abierto onCerrar={cerrar} titulo={titulo} acciones={<>
      <Boton variante="secundario" onClick={cerrar} disabled={cambio.isPending}>Volver</Boton>
      <Boton variante={cancelar ? 'peligro' : 'primario'} onClick={confirmar} disabled={invalido} cargando={cambio.isPending}>
        {clase ? 'Sí, cancelar clase' : cancelar ? 'Sí, cancelar sesión' : 'Guardar horario'}
      </Boton>
    </>}>
      <div className="rounded-lg bg-surface-2 p-3 text-sm wrap-anywhere text-muted">
        <p className="font-semibold text-ink">{sesion.nombre}</p>
        <p>{fechaConAnio(sesion.fecha)} · {rangoHorario(sesion.horaInicio, sesion.horaFin)} (Lima)</p>
        <p>{sesion.lugar}</p>
        {clase && <p>{clase.instructor.nombre} · {clase.inscritos} inscritos</p>}
      </div>
      {cancelar ? (
        <Campo etiqueta="Motivo de cancelación" obligatorio ayuda="Se incluirá en el aviso a los inscritos. Máximo 500 caracteres.">
          <Entrada data-autofocus required maxLength={500} value={motivo} onChange={e => cambiarMotivo(e.target.value)} />
        </Campo>
      ) : <>
        <Campo etiqueta="Nueva fecha" obligatorio>
          <Entrada data-autofocus type="date" required value={fecha} onChange={e => cambiarFecha(e.target.value)} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Inicio (Lima)" obligatorio>
            <Entrada type="time" required value={horaInicio} onChange={e => cambiarInicio(e.target.value)} />
          </Campo>
          <Campo etiqueta="Fin (Lima)" obligatorio>
            <Entrada type="time" required value={horaFin} onChange={e => cambiarFin(e.target.value)} />
          </Campo>
        </div>
        {horaFin && horaFin <= horaInicio && <p role="alert" className="text-sm text-danger">El fin debe ser posterior al inicio.</p>}
      </>}
      <p className="text-sm text-muted">{cancelar
        ? 'Se bloquearán el QR y la sala virtual. Esta acción no se puede deshacer.'
        : 'Se conservará la asistencia y se avisará a los inscritos del nuevo horario.'}</p>
      {cambio.isError && <p role="alert" className="text-sm text-danger">{error ?? mensajeDeError(cambio.error, 'No se pudo guardar el cambio.')}</p>}
    </Dialogo>
  )
}
