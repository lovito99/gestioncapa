import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Dialogo } from '@/components/ui/Dialogo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta, fechaConAnio } from '@/lib/formato'
import { Pestanas } from '@/components/ui/Pestanas'
import { ETIQUETA_MODALIDAD_SESION } from '@/paginas/cursos/formatoCurso'
import { cursos } from '@/servicios/cursos'
import { analizarEnlace, grabaciones, type Grabacion, type GrabacionesCurso } from '@/servicios/grabaciones'
import { detalleGrabacion } from './formatoGrabacion'

const botonPrincipal = 'inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-ink'

function DialogoEnlace({ cursoId, grabacion, onCerrar }: { cursoId: string; grabacion: Grabacion; onCerrar: () => void }) {
  const [url, cambiarUrl] = useState(grabacion.url ?? '')
  const cache = useQueryClient()
  const guardar = useMutation({
    mutationFn: () => grabaciones.guardar(cursoId, grabacion.sesionId, url.trim()),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: ['grabaciones', cursoId] }); onCerrar() },
  })
  const enlace = analizarEnlace(url.trim())
  const invalido = url.trim() !== '' && !enlace
  const enviar = (evento: FormEvent) => { evento.preventDefault(); if (enlace) guardar.mutate() }

  return <Dialogo abierto onCerrar={onCerrar} titulo={grabacion.url ? 'Reemplazar grabación' : 'Agregar grabación'} acciones={<>
    <Boton type="submit" form="enlace-grabacion" cargando={guardar.isPending} disabled={!enlace}>Guardar</Boton>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
  </>}>
    <form id="enlace-grabacion" onSubmit={enviar} className="flex flex-col gap-3 text-sm">
      <p className="text-muted">{grabacion.sesion} · {fechaConAnio(grabacion.fecha)}</p>
      <label className="flex flex-col gap-1.5 text-ink">
        Enlace de YouTube o Google Drive
        <Entrada type="url" value={url} onChange={e => cambiarUrl(e.target.value)} estado={invalido ? 'error' : 'normal'} data-autofocus />
      </label>
      {invalido && <p role="alert" className="text-danger">Solo se aceptan enlaces válidos de YouTube o Google Drive.</p>}
      {enlace?.fuente === 'DRIVE' && <Aviso tipo="advertencia" titulo="Es un enlace de Drive">Restringe el permiso del archivo para que no sea público.</Aviso>}
      {guardar.isError && <Aviso tipo="error" titulo="No se guardó">{mensajeDeError(guardar.error, 'Inténtalo otra vez.')}</Aviso>}
    </form>
  </Dialogo>
}

function Fila({ cursoId, grabacion, puedeGestionar, onEditar }: { cursoId: string; grabacion: Grabacion; puedeGestionar: boolean; onEditar: () => void }) {
  const cache = useQueryClient()
  const quitar = useMutation({
    mutationFn: () => grabaciones.quitar(cursoId, grabacion.sesionId),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['grabaciones', cursoId] }),
    onError: error => toast.error(mensajeDeError(error, 'No pudimos quitar la grabación.')),
  })
  const enDrive = grabacion.url && analizarEnlace(grabacion.url)?.fuente === 'DRIVE'

  return <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4">
    <div className="min-w-0">
      <p className="text-sm font-medium text-ink">{grabacion.sesion}</p>
      <p className="text-xs text-muted">{detalleGrabacion(grabacion)}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {!grabacion.url ? !puedeGestionar && <Etiqueta>Aún no disponible</Etiqueta>
        : puedeGestionar ? null
        : enDrive ? <a href={grabacion.url} target="_blank" rel="noreferrer" className={botonPrincipal}>Ver (abre en otra pestaña)</a>
        : <Link to={`/cursos/${cursoId}/grabaciones/${grabacion.sesionId}`} className={botonPrincipal}>Ver</Link>}
      {puedeGestionar && <>
        <Boton variante="secundario" onClick={onEditar} aria-label={`${grabacion.url ? 'Reemplazar' : 'Agregar'} la grabación de ${grabacion.sesion}`}>
          {grabacion.url ? 'Reemplazar' : 'Agregar grabación'}
        </Boton>
        {grabacion.url && <Boton variante="peligro" cargando={quitar.isPending} onClick={() => quitar.mutate()} aria-label={`Quitar la grabación de ${grabacion.sesion}`}>Quitar</Boton>}
      </>}
    </div>
  </li>
}

type Vista = 'sesiones' | 'material' | 'grabaciones'
const VISTAS: { valor: Vista; texto: string }[] = [
  { valor: 'sesiones', texto: 'Sesiones' }, { valor: 'material', texto: 'Material' }, { valor: 'grabaciones', texto: 'Grabaciones' },
]

/** Pestañas «Sesiones» y «Material» del inscrito. */
function OtrasVistas({ cursoId, vista, datos }: { cursoId: string; vista: Exclude<Vista, 'grabaciones'>; datos: GrabacionesCurso }) {
  const curso = useQuery({ queryKey: ['curso', cursoId], queryFn: () => cursos.obtener(cursoId) })
  if (curso.isPending) return <Cargando />
  if (curso.isError) return <ErrorCarga mensaje="No pudimos cargar el curso." onReintentar={curso.refetch} />
  const tarjeta = 'flex flex-col items-start gap-1 rounded-xl border border-line bg-white p-4 text-sm'

  if (vista === 'material') return <ul className="flex flex-col gap-3">{curso.data.modulos.map(modulo => <li key={modulo.id} className={tarjeta}>
    <p className="font-medium text-ink">{modulo.titulo}</p>
    {modulo.materiales.length === 0 ? <p className="text-muted">Sin material todavía.</p>
      : modulo.materiales.map(m => <Link key={m.id} to={`/cursos/${cursoId}`} className="text-brand underline">{m.titulo}</Link>)}
  </li>)}</ul>

  return <ul className="flex flex-col gap-3">{curso.data.sesiones.filter(s => s.estado === 'PROGRAMADA').map(sesion => {
    const grabacion = datos.grabaciones.find(g => g.sesionId === sesion.id)
    return <li key={sesion.id} className={tarjeta}>
      <p className="font-medium text-ink">{sesion.nombre}</p>
      <p className="text-xs text-muted">{fechaConAnio(sesion.fecha)} · {sesion.horaInicio} · {ETIQUETA_MODALIDAD_SESION[sesion.modalidad]}</p>
      {grabacion?.url && <Link to={`/cursos/${cursoId}/grabaciones/${sesion.id}`} className="rounded-lg border border-brand px-3 py-1 text-xs font-semibold text-brand hover:bg-brand-soft">Ver grabación</Link>}
    </li>
  })}</ul>
}

/** Figma 14/12 · Grabaciones: pestaña del inscrito y gestión de quien dicta el curso. */
export function GrabacionesPagina() {
  const { id = '' } = useParams()
  const consulta = useQuery({ queryKey: ['grabaciones', id], queryFn: () => grabaciones.listar(id) })
  const [editada, cambiarEditada] = useState<Grabacion | null>(null)
  const [vista, cambiarVista] = useState<Vista>('grabaciones')
  const cerrar = useCallback(() => cambiarEditada(null), [])
  const datos = consulta.data
  const gestiona = datos?.puedeGestionar ?? false
  const hasta = datos?.disponiblesHasta

  return (
    <div className="mx-auto flex max-w-300 flex-col gap-4 px-4 py-8 wrap-anywhere sm:px-10">
      <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
      <header>
        <h1 className="font-serif text-2xl font-bold text-ink">{gestiona || !datos ? 'Grabaciones' : datos.curso}</h1>
        {datos && <p className="text-sm text-muted">{gestiona ? datos.curso : hasta ? 'Curso cerrado' : 'Inscripción confirmada'}</p>}
      </header>
      {datos && !gestiona && <Pestanas etiqueta="Secciones del curso" valor={vista} onCambiar={cambiarVista} opciones={VISTAS} />}
      {consulta.isPending ? <Cargando />
        : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar las grabaciones.')} onReintentar={consulta.refetch} />
        : vista !== 'grabaciones' && !gestiona ? <OtrasVistas cursoId={id} vista={vista} datos={consulta.data} />
        : !consulta.data.disponibles ? <Aviso tipo="advertencia" titulo={`Las grabaciones de este curso estuvieron disponibles hasta el ${hasta ? fechaCompleta(hasta) : 'cierre del plazo'}.`} />
        : <>
          {!gestiona && <p className="rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">Las grabaciones estarán disponibles hasta 3 meses después del cierre del curso. Verlas no cuenta como asistencia.</p>}
          {consulta.data.grabaciones.length === 0 ? <p className="text-sm text-muted">Todavía no hay sesiones programadas.</p>
            : <ul className="flex flex-col gap-3">{consulta.data.grabaciones.map(grabacion => (
              <Fila key={grabacion.sesionId} cursoId={id} grabacion={grabacion} puedeGestionar={gestiona} onEditar={() => cambiarEditada(grabacion)} />
            ))}</ul>}
        </>}
      {editada && <DialogoEnlace cursoId={id} grabacion={editada} onCerrar={cerrar} />}
    </div>
  )
}
