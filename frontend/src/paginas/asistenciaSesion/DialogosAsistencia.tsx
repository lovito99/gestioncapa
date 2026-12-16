import { useQuery } from '@tanstack/react-query'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Dialogo } from '@/components/ui/Dialogo'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Segmentado } from '@/components/ui/Segmentado'
import { mensajeDeError } from '@/lib/api'
import { cn } from '@/lib/cn'
import { horaCorta, fechaCompleta } from '@/lib/formato'
import {
  asistenciaSesion, ETIQUETA_ESTADO, type CambioAsistencia, type RegistroSesion, type TipoJustificacion,
} from '@/servicios/asistenciaSesion'
import { OPCIONES_ESTADO } from './estados'

const TIPOS: [TipoJustificacion, string][] = [['PERMISO_PREVIO', 'Permiso previo'], ['JUSTIFICACION_POSTERIOR', 'Justificación posterior']]
const LIMITE_SUSTENTO = 5 * 1024 * 1024

function leerBase64(archivo: File) {
  return new Promise<string>((resolve, reject) => {
    const lector = new FileReader()
    lector.onload = () => resolve(String(lector.result).split(',')[1] ?? '')
    lector.onerror = () => reject(new Error('No pudimos leer el archivo.'))
    lector.readAsDataURL(archivo)
  })
}

/** «Cambiar asistencia»: nuevo estado, tipo de justificación, motivo obligatorio y sustento opcional. */
export function DialogoCambio({ registro, onCerrar, onGuardar, guardando, error }: {
  registro: RegistroSesion
  onCerrar: () => void
  onGuardar: (cambio: CambioAsistencia) => void
  guardando: boolean
  error: unknown
}) {
  const [estado, cambiarEstado] = useState(registro.estado)
  const [tipo, cambiarTipo] = useState<TipoJustificacion>('PERMISO_PREVIO')
  const [motivo, cambiarMotivo] = useState('')
  const [sustento, cambiarSustento] = useState<CambioAsistencia['sustento']>()
  const [errorArchivo, cambiarErrorArchivo] = useState('')

  async function adjuntar(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0]
    cambiarSustento(undefined)
    cambiarErrorArchivo('')
    if (!archivo) return
    if (archivo.size > LIMITE_SUSTENTO) return cambiarErrorArchivo('El archivo no puede superar 5 MB.')
    try {
      cambiarSustento({ archivo: archivo.name, contenidoBase64: await leerBase64(archivo) })
    } catch {
      cambiarErrorArchivo('No pudimos leer el archivo. Selecciónalo de nuevo.')
    }
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!motivo.trim()) return
    onGuardar({ estado, motivo: motivo.trim(), ...(estado === 'JUSTIFICADA' && { tipoJustificacion: tipo, sustento }) })
  }

  return (
    <Dialogo abierto onCerrar={onCerrar} titulo="Cambiar asistencia" acciones={<>
      <Boton type="submit" form="cambiar-asistencia" cargando={guardando} disabled={!motivo.trim()}>Guardar cambio</Boton>
      <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    </>}>
      <form id="cambiar-asistencia" onSubmit={enviar} className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto text-sm text-ink">
        <p className="text-muted">{registro.participante.nombre} · Estado actual: {ETIQUETA_ESTADO[registro.estado]}</p>
        <p className="font-semibold">Nuevo estado</p>
        <Segmentado etiqueta="Nuevo estado" valor={estado} opciones={OPCIONES_ESTADO} onCambiar={cambiarEstado} />
        {estado === 'JUSTIFICADA' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-semibold">Tipo de justificación</legend>
            {TIPOS.map(([valor, texto]) => (
              <label key={valor} className={cn('flex items-center gap-2 rounded-lg border px-3 py-2.5', tipo === valor ? 'border-brand bg-brand-soft' : 'border-muted-3')}>
                <input type="radio" name="tipo" checked={tipo === valor} onChange={() => cambiarTipo(valor)} className="accent-brand" />
                {texto}
              </label>
            ))}
          </fieldset>
        )}
        <label className="flex flex-col gap-1.5 font-semibold">
          Motivo (obligatorio)
          <textarea value={motivo} onChange={e => cambiarMotivo(e.target.value)} required maxLength={500} rows={3}
            className="rounded-lg border border-muted-3 p-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-brand-light" />
        </label>
        {estado === 'JUSTIFICADA' && (
          <label className="flex flex-col gap-1.5 font-semibold">
            Sustento (opcional)
            <input type="file" accept="application/pdf,image/*" onChange={adjuntar} className="rounded-lg border border-muted-3 p-2 font-normal" />
            <span className={cn('text-xs font-normal', errorArchivo ? 'text-danger' : 'text-muted')}>{errorArchivo || 'PDF o imagen de hasta 5 MB.'}</span>
          </label>
        )}
        {Boolean(error) && <Aviso tipo="error" titulo="No se guardó el cambio">{mensajeDeError(error, 'Inténtalo otra vez.')}</Aviso>}
      </form>
    </Dialogo>
  )
}

/** «Historial de cambios»: quién cambió qué, cuándo y por qué. Solo lectura. */
export function DialogoHistorial({ claseId, registro, sesion, onCerrar }: {
  claseId: string
  registro: RegistroSesion
  sesion: string
  onCerrar: () => void
}) {
  const consulta = useQuery({
    queryKey: ['clases', claseId, 'historialAsistencia', registro.participante.id],
    queryFn: () => asistenciaSesion.historial(claseId, registro.participante.id),
  })
  return (
    <Dialogo abierto onCerrar={onCerrar} titulo="Historial de cambios"
      acciones={<Boton variante="secundario" onClick={onCerrar} data-autofocus>Cerrar</Boton>}>
      <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto text-sm">
        <p className="text-muted">{registro.participante.nombre} · {sesion}</p>
        {consulta.isPending ? <Cargando /> : consulta.isError
          ? <ErrorCarga mensaje="No pudimos cargar el historial." onReintentar={consulta.refetch} />
          : consulta.data.length === 0 ? <p>Sin cambios: se mantiene el registro original.</p>
          : <ol className="flex flex-col gap-2">{consulta.data.map(entrada => (
            <li key={`${entrada.fecha}-${entrada.nuevo}`} className="rounded-lg border border-line p-3">
              <p className="font-medium text-ink">{entrada.anterior
                ? `${ETIQUETA_ESTADO[entrada.anterior]} → ${ETIQUETA_ESTADO[entrada.nuevo]}`
                : `Registro automático: ${ETIQUETA_ESTADO[entrada.nuevo]}`}</p>
              <p className="text-xs text-muted">{fechaCompleta(entrada.fecha)}, {horaCorta(entrada.fecha)} · {entrada.autor}</p>
              <p className="text-xs text-muted">{entrada.motivo && `Motivo: ${entrada.motivo} · `}IP {entrada.ip ?? '—'}</p>
            </li>
          ))}</ol>}
        <p className="text-xs text-muted">El historial no se puede editar ni borrar.</p>
      </div>
    </Dialogo>
  )
}
