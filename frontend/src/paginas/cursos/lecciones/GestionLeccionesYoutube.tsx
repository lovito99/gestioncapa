import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/auth/useAuth'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { esApiError, mensajeDeError } from '@/lib/api'
import { tituloModulo } from '@/lib/tituloModulo'
import { leerPdfBase64, type ModuloCurso } from '@/servicios/cursos'
import { leccionesYoutube, type LeccionYoutube, type ListaLecciones, type NuevaLeccion, type OrdenLecciones } from '@/servicios/lecciones'
import { formatearDuracion, moverLeccion } from './presentacionLecciones'

export function GestionLeccionesYoutube({ cursoId, modulos }: { cursoId: string; modulos: ModuloCurso[] }) {
  const { usuario } = useAuth()
  const cache = useQueryClient()
  const clave = ['leccionesYoutube', cursoId, usuario?.id]
  const consulta = useQuery({ queryKey: clave, queryFn: () => leccionesYoutube.listar(cursoId), retry: false })
  const [borradorOrden, editarOrden] = useState<OrdenLecciones | null>(null)
  const [anuncio, anunciar] = useState('')
  const recuperarFoco = useRef<HTMLButtonElement | null>(null)
  useLayoutEffect(() => {
    const boton = recuperarFoco.current
    if (boton?.isConnected) boton.focus({ preventScroll: true })
    recuperarFoco.current = null
  }, [borradorOrden])
  const [editandoPdf, editarPdf] = useState<string | null>(null)
  const [agregandoEn, agregarEn] = useState<string | null>(null)
  const tituloSeccion = useId()
  const actualizar = () => cache.invalidateQueries({ queryKey: ['leccionesYoutube', cursoId] })

  const alta = useMutation({
    mutationFn: (datos: NuevaLeccion) => leccionesYoutube.crear(cursoId, datos),
    onSuccess: async () => { anunciar('Lección guardada.'); await actualizar() },
  })
  const guardarOrden = useMutation({
    mutationFn: (orden: OrdenLecciones) => leccionesYoutube.ordenar(cursoId, orden),
    onSuccess: async lista => {
      cache.setQueryData<ListaLecciones>(clave, actual => actual && ({ ...actual, ...lista }))
      editarOrden(null)
      anunciar('Orden guardado.')
      await actualizar()
    },
  })
  const adjuntar = useMutation({
    mutationFn: async ({ id, archivo }: { id: string; archivo: File }) =>
      leccionesYoutube.adjuntar(cursoId, id, await leerPdfBase64(archivo)),
    onSuccess: async () => {
      anunciar('PDF guardado.')
      editarPdf(null)
      await actualizar()
    },
  })

  if (consulta.isPending) return <Cargando texto="Cargando lecciones…" />
  if (consulta.isError) return <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar las lecciones.')}
    onReintentar={consulta.refetch} />
  const datos = consulta.data
  const ids = borradorOrden?.ids ?? datos.lecciones.map(item => item.id)
  const porId = new Map(datos.lecciones.map(item => [item.id, item]))
  const lista = ids.flatMap(id => { const item = porId.get(id); return item ? [item] : [] })
  const ocupada = alta.isPending || guardarOrden.isPending || adjuntar.isPending

  function mover(item: LeccionYoutube, paso: -1 | 1, boton: HTMLButtonElement) {
    if (ocupada) return
    const siguiente = moverLeccion(ids, item.id, paso)
    if (siguiente === ids) return
    if (document.activeElement === boton) recuperarFoco.current = boton
    editarOrden({ revision: borradorOrden?.revision ?? datos.revision, ids: siguiente })
    anunciar(`${item.titulo}, posición ${siguiente.indexOf(item.id) + 1} de ${siguiente.length}.`)
  }

  async function recargarOrden() {
    editarOrden(null)
    guardarOrden.reset()
    await consulta.refetch()
  }

  return <section aria-labelledby={tituloSeccion} className="space-y-4">
    <h2 id={tituloSeccion} className="sr-only">Lecciones de YouTube</h2>
    {datos.puedeGestionar && <p className="text-sm text-muted">El agremiado ve las lecciones en este mismo orden. Usa «Subir» y «Bajar» para cambiarlo.</p>}
    {!datos.puedeGestionar && datos.lecciones.length === 0 &&
      <p className="text-sm text-muted">Las lecciones de YouTube se agregan en cursos grabados abiertos con acceso gratuito al video.</p>}
    {anuncio && <p role="status" className="text-sm text-muted">{anuncio}</p>}
    {agruparPorModulo(lista, datos.puedeGestionar ? modulos : []).map(grupo => <section key={grupo.clave}
      aria-label={grupo.titulo} className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line bg-surface-2 px-4 py-3">
        <h3 className="font-semibold text-ink wrap-anywhere">{grupo.titulo}</h3>
        <p className="text-xs text-muted">{grupo.lecciones.length === 1 ? '1 lección' : `${grupo.lecciones.length} lecciones`}</p>
      </div>
      {grupo.lecciones.length > 0 && <ol className="divide-y divide-line">
        {grupo.lecciones.map(item => {
          const indice = lista.indexOf(item)
          return <li key={item.id} className="space-y-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{indice + 1}</span>
              <span aria-hidden className="h-10 w-16 shrink-0 rounded bg-brand-ink max-sm:hidden" />
              <div className="min-w-40 flex-1">
                <h4 className="text-ink wrap-anywhere">{item.titulo}</h4>
                <p className="text-xs text-muted wrap-anywhere">{item.youtubeId ? `youtube.com/watch?v=${item.youtubeId} · ` : ''}{formatearDuracion(item.duracionSegundos)}</p>
              </div>
              {item.youtubeId && item.duracionSegundos !== null && <Etiqueta tono="exito">Video verificado</Etiqueta>}
              {datos.puedeGestionar && <div className="flex flex-wrap gap-2">
                <Boton variante="secundario" aria-label={`Subir: ${item.titulo}`} aria-disabled={indice === 0 || ocupada}
                  onClick={evento => mover(item, -1, evento.currentTarget)}>Subir</Boton>
                <Boton variante="secundario" aria-label={`Bajar: ${item.titulo}`} aria-disabled={indice === lista.length - 1 || ocupada}
                  onClick={evento => mover(item, 1, evento.currentTarget)}>Bajar</Boton>
                <Boton variante="secundario" disabled={ocupada} aria-expanded={editandoPdf === item.id}
                  aria-label={`${item.tienePdf ? 'Reemplazar' : 'Adjuntar'} PDF: ${item.titulo}`}
                  onClick={() => { adjuntar.reset(); editarPdf(editandoPdf === item.id ? null : item.id) }}>
                  {item.tienePdf ? 'Reemplazar PDF' : 'Adjuntar PDF'}
                </Boton>
              </div>}
            </div>
            {editandoPdf === item.id && <form className="space-y-2" onSubmit={evento => {
              evento.preventDefault()
              const archivo = new FormData(evento.currentTarget).get('archivo')
              if (archivo instanceof File) adjuntar.mutate({ id: item.id, archivo })
            }}>
              <Campo etiqueta="Archivo PDF de la lección" obligatorio ayuda="Hasta 5 MB">
                <Entrada className="h-auto min-h-11 py-2" name="archivo" type="file" accept=".pdf,application/pdf" required />
              </Campo>
              {adjuntar.error && <p role="alert" className="text-sm text-danger">
                {mensajeDeError(adjuntar.error, adjuntar.error instanceof Error ? adjuntar.error.message : 'No se pudo guardar el PDF.')}
              </p>}
              <Boton type="submit" cargando={adjuntar.isPending} disabled={ocupada}>Guardar PDF</Boton>
            </form>}
          </li>
        })}
      </ol>}
      {datos.puedeGestionar && grupo.admiteAlta && <div className="border-t border-line px-4 py-2">
        {agregandoEn === grupo.moduloId
          ? <FormularioLeccion modulo={{ id: grupo.moduloId, titulo: grupo.nombre }} bloqueado={ocupada || borradorOrden !== null}
              error={alta.error} crear={async nueva => { await alta.mutateAsync(nueva); agregarEn(null) }} cerrar={() => { alta.reset(); agregarEn(null) }} />
          : <button type="button" disabled={ocupada || borradorOrden !== null} aria-label={`Agregar lección en video a ${grupo.nombre}`}
              className="min-h-10 rounded text-sm font-semibold text-brand hover:underline disabled:text-muted"
              onClick={() => { alta.reset(); agregarEn(grupo.moduloId) }}>+ Agregar lección en video</button>}
      </div>}
    </section>)}
    {borradorOrden && <div className="space-y-2">
      {guardarOrden.error && <Aviso tipo="error" titulo="Orden sin guardar">
        {mensajeDeError(guardarOrden.error, 'No se pudo guardar el orden.')}
      </Aviso>}
      <div className="flex flex-wrap gap-2">
        <Boton cargando={guardarOrden.isPending} disabled={ocupada}
          onClick={() => guardarOrden.mutate(borradorOrden)}>Guardar orden</Boton>
        <Boton variante="secundario" disabled={ocupada} onClick={() => void recargarOrden()}>Recargar orden</Boton>
      </div>
    </div>}
  </section>
}

type Grupo = { clave: string; moduloId: string; nombre: string; titulo: string; lecciones: LeccionYoutube[]; admiteAlta: boolean }

/** Respeta el orden global de las lecciones y añade al final los módulos que aún no tienen ninguna. */
function agruparPorModulo(lista: LeccionYoutube[], modulos: ModuloCurso[]): Grupo[] {
  const nuevo = (moduloId: string, nombre: string, clave: string): Grupo => {
    const modulo = modulos.find(m => m.id === moduloId)
    return { clave, moduloId, nombre: modulo?.titulo ?? nombre, titulo: modulo ? tituloModulo(modulo) : nombre, lecciones: [], admiteAlta: false }
  }
  const grupos: Grupo[] = []
  for (const leccion of lista) {
    let grupo = grupos.at(-1)
    if (grupo?.moduloId !== leccion.moduloId) grupos.push(grupo = nuevo(leccion.moduloId, leccion.modulo, leccion.id))
    grupo.lecciones.push(leccion)
  }
  for (const modulo of modulos.toSorted((a, b) => a.orden - b.orden)) {
    const ultimo = grupos.findLast(grupo => grupo.moduloId === modulo.id)
    if (ultimo) ultimo.admiteAlta = true
    else grupos.push({ ...nuevo(modulo.id, modulo.titulo, modulo.id), admiteAlta: true })
  }
  return grupos
}

function FormularioLeccion({ modulo, bloqueado, error, crear, cerrar }: {
  modulo: Pick<ModuloCurso, 'id' | 'titulo'>
  cerrar: () => void
  bloqueado: boolean
  error: unknown
  crear: (datos: NuevaLeccion) => Promise<unknown>
}) {
  const solicitud = useRef<{ clave: string; operacionId: string } | null>(null)
  const campos = esApiError(error) ? error.fields : {}
  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const formulario = evento.currentTarget
    const entrada = new FormData(formulario)
    const titulo = String(entrada.get('titulo') ?? '').trim()
    const moduloId = modulo.id
    const url = String(entrada.get('url') ?? '').trim()
    const clave = JSON.stringify([titulo, moduloId, url])
    if (solicitud.current?.clave !== clave) solicitud.current = { clave, operacionId: crypto.randomUUID() }
    try {
      await crear({ titulo, moduloId, url, operacionId: solicitud.current.operacionId })
      solicitud.current = null
      formulario.reset()
    } catch {
      // El error de la mutación mantiene el formulario disponible para corregir o reintentar.
    }
  }

  return <form className="space-y-3 py-2" onSubmit={evento => void guardar(evento)}>
    <fieldset disabled={bloqueado} className="grid min-w-0 gap-3 sm:grid-cols-2">
      <legend className="mb-2 font-semibold text-ink wrap-anywhere">Agregar lección a {modulo.titulo}</legend>
      <Campo etiqueta="Título de la lección" obligatorio error={campos.titulo}>
        <Entrada name="titulo" required maxLength={160} />
      </Campo>
      <Campo etiqueta="Enlace de YouTube" obligatorio className="sm:col-span-2" error={campos.url}
        ayuda="Usa un video no listado que permita inserción. La duración se obtiene al guardar.">
        <Entrada name="url" type="url" required maxLength={2048} />
      </Campo>
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Boton type="submit">Guardar lección</Boton>
        <Boton variante="secundario" onClick={cerrar}>Cerrar</Boton>
      </div>
    </fieldset>
    {!!error && <Aviso tipo="error" titulo="Lección sin guardar">{mensajeDeError(error, 'No se pudo guardar la lección.')}</Aviso>}
  </form>
}
