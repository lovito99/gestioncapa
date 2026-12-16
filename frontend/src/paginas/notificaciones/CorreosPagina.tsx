import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Boton } from '@/components/ui/Boton'
import { EncabezadoPagina, Tabla, type Columna } from '@/components/ui/Tabla'
import { Aviso } from '@/components/ui/Aviso'
import { Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { capacidades } from '@/lib/capacidades'
import {
  etiquetasEstadoCorreo, etiquetasTipoCorreo, notificacionesCorreo, type AvisoCorreo, type EstadoCorreo, type TipoCorreo,
} from '@/servicios/notificacionesCorreo'

const motivos: Record<string, string> = {
  SMTP_RESULTADO_INCIERTO: 'La aceptación no se pudo verificar. Consulta el registro SMTP antes de reenviar.',
  SMTP_RECHAZADO: 'El servidor SMTP rechazó el mensaje.',
  SMTP_FALLO_TEMPORAL: 'El servidor SMTP no aceptó el mensaje. Hay un reintento programado.',
  SMTP_INTENTOS_AGOTADOS: 'Se agotaron los intentos de envío.',
  SMTP_NO_ENTREGADO: 'El servidor no confirmó el envío.',
  DESTINATARIO_CAMBIADO: 'La cuenta está inactiva o su correo cambió.',
  CORREO_INVALIDO: 'La dirección de correo es inválida.',
  CONTENIDO_INVALIDO: 'No se pudo preparar el correo. Revisa la configuración del enlace.',
}

const fechaLima = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima',
})
const hora = (fecha: string) => fechaLima.format(new Date(fecha))

function Reintentar({ aviso }: { aviso: AvisoCorreo }) {
  const cache = useQueryClient()
  const reintentar = useMutation({ mutationFn: notificacionesCorreo.reintentar, onSuccess: () => cache.invalidateQueries({ queryKey: ['correos'] }) })
  return (
    <li className="space-y-2 rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold text-ink wrap-anywhere">{aviso.destinatario ?? etiquetasTipoCorreo[aviso.tipo]}</h2>
        <span className="rounded bg-brand-soft px-2 py-1 text-sm font-medium text-ink">{etiquetasEstadoCorreo[aviso.estado]}</span>
      </div>
      {aviso.destinatario && <p className="text-sm text-muted">Evento: {etiquetasTipoCorreo[aviso.tipo]}</p>}
      <div className="flex flex-wrap gap-4 text-sm">
        {aviso.cursoId ? <Link className="text-brand underline" to={'/cursos/' + aviso.cursoId}>Curso #{aviso.cursoId}</Link> : 'Clase independiente'}
        {aviso.pagoId && <Link className="text-brand underline" to={'/admin/pagos?pago=' + aviso.pagoId}>Pago #{aviso.pagoId}</Link>}
      </div>
      <p className="text-sm text-muted">{aviso.intentos} {aviso.intentos === 1 ? 'intento' : 'intentos'} · Registrado el {hora(aviso.creadoEn)}</p>
      {aviso.enviadoEn && <p className="text-sm text-muted">Aceptación SMTP el {hora(aviso.enviadoEn)}</p>}
      {aviso.proximoIntentoEn && <p className="text-sm text-muted">Próximo intento desde el {hora(aviso.proximoIntentoEn)}</p>}
      {aviso.ultimoError && <p className="text-sm text-ink">Error: {motivos[aviso.ultimoError] ?? 'El resultado requiere revisión.'}</p>}
      {aviso.estado === 'INCIERTO' && <p className="break-all text-xs text-muted">Identificador del aviso {aviso.id}</p>}
      {capacidades.reintentoCorreo && aviso.estado === 'FALLIDO' && <div className="flex flex-wrap items-center gap-3">
        <Boton variante="secundario" className="text-brand ring-brand" cargando={reintentar.isPending}
          aria-label={`Reintentar: ${etiquetasTipoCorreo[aviso.tipo]}${aviso.destinatario ? ` a ${aviso.destinatario}` : ''}`}
          onClick={() => reintentar.mutate(aviso.id)}>Reintentar</Boton>
        {reintentar.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(reintentar.error, 'No pudimos reintentar el envío.')}</p>}
      </div>}
    </li>
  )
}

const columnas: Columna<AvisoCorreo>[] = [
  { titulo: 'Destinatario', principal: true, celda: aviso => <div className="wrap-anywhere">
    <p>{aviso.destinatario ?? '—'}</p>
    <p className="flex flex-wrap gap-3 text-xs font-normal">
      <Link className="text-brand underline" to={'/cursos/' + aviso.cursoId}>Curso #{aviso.cursoId}</Link>
      {aviso.pagoId && <Link className="text-brand underline" to={'/admin/pagos?pago=' + aviso.pagoId}>Pago #{aviso.pagoId}</Link>}
    </p>
  </div> },
  { titulo: 'Evento', celda: aviso => <>
    <p>{etiquetasTipoCorreo[aviso.tipo]}</p>
    <p className="text-xs text-muted">{aviso.enviadoEn ? `Aceptación SMTP el ${hora(aviso.enviadoEn)}` : `Registrado el ${hora(aviso.creadoEn)}`}</p>
  </> },
  { titulo: 'Error', celda: aviso => <>
    <p>{aviso.ultimoError ? motivos[aviso.ultimoError] ?? 'El resultado requiere revisión.' : etiquetasEstadoCorreo[aviso.estado]}</p>
    {aviso.proximoIntentoEn && <p className="text-xs text-muted">Próximo intento desde el {hora(aviso.proximoIntentoEn)}</p>}
    {aviso.estado === 'INCIERTO' && <p className="break-all text-xs text-muted">Identificador del aviso {aviso.id}</p>}
  </> },
  { titulo: 'Intentos', celda: aviso => aviso.intentos },
  { titulo: 'Acción', celda: aviso => <Reintentar aviso={aviso} /> },
]

export function CorreosPagina() {
  const [tipo, setTipo] = useState<TipoCorreo | ''>('')
  const [estado, setEstado] = useState<EstadoCorreo | ''>('')
  const [pagina, setPagina] = useState(1)
  const correos = useQuery({
    queryKey: ['correos', tipo, estado, pagina],
    queryFn: () => notificacionesCorreo.listar({ tipo, estado, pagina }),
    refetchInterval: 30000,
  })

  return (
    <div className="mx-auto max-w-300 space-y-5 px-4 py-6 sm:px-10 sm:py-10">
      <EncabezadoPagina titulo="Correos con error" detalle="Envíos que fallaron. El sistema los reintenta automáticamente." />
      <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium text-ink">
          <span>Tipo de aviso</span>
          <Selector value={tipo} onChange={event => { setTipo(event.target.value as TipoCorreo | ''); setPagina(1) }}>
            <option value="">Todos los tipos</option>
            {Object.entries(etiquetasTipoCorreo).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </Selector>
        </label>
        <label className="space-y-1 text-sm font-medium text-ink">
          <span>Estado</span>
          <Selector value={estado} onChange={event => { setEstado(event.target.value as EstadoCorreo | ''); setPagina(1) }}>
            <option value="">Todos los estados</option>
            {Object.entries(etiquetasEstadoCorreo).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </Selector>
        </label>
      </div>
      {correos.isPending ? <Cargando texto="Cargando notificaciones…" />
        : correos.isError ? <ErrorCarga mensaje={mensajeDeError(correos.error, 'No pudimos cargar las notificaciones.')} onReintentar={() => void correos.refetch()} />
          : <>
            {!correos.data.habilitado && <Aviso titulo="Envío pausado">Puedes consultar los avisos registrados.</Aviso>}
            <section aria-label="Resumen de envíos" className="space-y-1 text-sm text-ink">
              <p>Pendientes {correos.data.resumen.pendientes} · Fallidos {correos.data.resumen.fallidos} · Inciertos {correos.data.resumen.inciertos}</p>
              {correos.data.resumen.pendienteDesde && <p className="text-muted">Aviso pendiente más antiguo del {hora(correos.data.resumen.pendienteDesde)}</p>}
            </section>
            {correos.data.items.length === 0
              ? <p role="status" className="py-5 text-muted">No hay avisos para los filtros seleccionados.</p>
              : <Tabla etiqueta="Avisos por correo" columnas={columnas} filas={correos.data.items} clave={aviso => aviso.id} />}
            {(pagina > 1 || correos.data.haySiguiente) && <nav aria-label="Páginas de avisos" className="flex flex-wrap items-center gap-3">
              <Boton variante="secundario" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</Boton>
              <span className="text-sm text-muted">Página {pagina}</span>
              <Boton variante="secundario" disabled={!correos.data.haySiguiente} onClick={() => setPagina(pagina + 1)}>Siguiente</Boton>
            </nav>}
          </>}
    </div>
  )
}
