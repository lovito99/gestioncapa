import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, MessagesSquare } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta, horaCorta } from '@/lib/formato'
import { foro, type MensajeForo } from '@/servicios/foro'

type Props = { sesionId: string; usuarioId: string; nombre: string }

export function ForoSesion(props: Props) {
  const [abierto, abrir] = useState(false)
  const panel = useId()
  return <div className="w-full min-w-0 text-sm wrap-anywhere">
    <button type="button" aria-expanded={abierto} aria-controls={panel} onClick={() => abrir(!abierto)}
      className="flex min-h-10 items-center gap-2 font-semibold text-brand hover:underline">
      <MessagesSquare aria-hidden className="size-4" />
      Foro de preguntas<span className="sr-only"> de {props.nombre}</span>
      <ChevronDown aria-hidden className={abierto ? 'size-4 rotate-180' : 'size-4'} />
    </button>
    <div id={panel}>{abierto && <Hilo {...props} />}</div>
  </div>
}

function Hilo({ sesionId, usuarioId, nombre }: Props) {
  const cache = useQueryClient()
  const clave = ['foro', sesionId, usuarioId]
  const consulta = useInfiniteQuery({
    queryKey: clave, initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => foro.consultar(sesionId, pageParam),
    getNextPageParam: pagina => pagina.siguiente,
    retry: false, gcTime: 0, refetchOnWindowFocus: true,
  })
  const actualizar = () => cache.invalidateQueries({ queryKey: clave })
  const [seleccion, seleccionar] = useState<string | null>(null)
  const cerrar = useCallback(() => seleccionar(null), [])
  const eliminar = useMutation({
    mutationFn: (id: string) => foro.eliminar(sesionId, id),
    onSuccess: cerrar, onSettled: actualizar,
  })

  if (consulta.isPending) return <Cargando texto="Cargando preguntas…" />
  if (consulta.isError) return <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el foro.')} onReintentar={consulta.refetch} />
  const { puedePublicar, puedeEliminar } = consulta.data.pages[0]
  const mensajes = consulta.data.pages.flatMap(pagina => pagina.items)
  const elegido = mensajes.find(mensaje => mensaje.id === seleccion)

  return <section aria-label={`Preguntas de ${nombre}`} className="space-y-3">
    {puedePublicar && <Redactar sesionId={sesionId} pregunta={elegido} respondiendo={seleccion !== null} cancelar={cerrar} actualizar={actualizar} />}
    {!puedePublicar && !puedeEliminar && <p className="text-muted">El foro está cerrado para nuevos mensajes.</p>}
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <p className="text-muted">{mensajes.length ? 'Más recientes primero' : 'Aún no hay preguntas.'}</p>
      <button type="button" className="min-h-10 font-semibold text-brand hover:underline"
        disabled={consulta.isFetching} onClick={() => void consulta.refetch()}>Actualizar</button>
    </div>
    <div className="divide-y divide-line">
      {mensajes.map(mensaje => <article key={mensaje.id} className="space-y-2 border-line py-3">
        <header className="flex flex-wrap items-baseline justify-between gap-x-2">
          <strong className="text-ink">{mensaje.autor}</strong>
          <time dateTime={mensaje.creadoEn} className="text-xs text-muted">
            {fechaCompleta(mensaje.creadoEn)} · {horaCorta(mensaje.creadoEn)} (Lima)
          </time>
        </header>
        {mensaje.preguntaId && <blockquote className="border-l-2 border-brand pl-3 text-muted">
          {mensaje.pregunta ?? 'Pregunta eliminada'}
        </blockquote>}
        <p className="whitespace-pre-wrap text-ink">{mensaje.texto}</p>
        {puedePublicar && !mensaje.preguntaId && <button type="button" onClick={() => seleccionar(mensaje.id)}
          className="min-h-10 font-semibold text-brand hover:underline">Responder</button>}
        {puedeEliminar && <button type="button" onClick={() => { eliminar.reset(); seleccionar(mensaje.id) }}
          className="min-h-10 font-semibold text-danger-strong hover:underline">Eliminar mensaje</button>}
      </article>)}
    </div>
    {consulta.hasNextPage && <Boton variante="secundario" cargando={consulta.isFetchingNextPage}
      disabled={consulta.isFetching} onClick={() => void consulta.fetchNextPage()}>Ver anteriores</Boton>}
    {puedeEliminar && elegido && <Dialogo abierto titulo="¿Eliminar este mensaje?" onCerrar={cerrar} acciones={<>
      <Boton data-autofocus variante="secundario" onClick={cerrar}>Cancelar</Boton>
      <Boton variante="peligro" cargando={eliminar.isPending} onClick={() => eliminar.mutate(elegido.id)}>Eliminar</Boton>
    </>}>
      <p className="line-clamp-3 wrap-anywhere text-muted">{elegido.texto}</p>
      <p>El texto desaparecerá del foro y de las citas. Esta acción no se puede deshacer.</p>
      {eliminar.isError && <p role="alert">{mensajeDeError(eliminar.error, 'No pudimos eliminar el mensaje.')}</p>}
    </Dialogo>}
  </section>
}

type Editor = {
  sesionId: string
  pregunta?: MensajeForo
  respondiendo: boolean
  cancelar: () => void
  actualizar: () => Promise<void>
}

function Redactar({ sesionId, pregunta, respondiendo, cancelar, actualizar }: Editor) {
  const [texto, escribir] = useState('')
  const campo = useRef<HTMLTextAreaElement>(null)
  const publicar = useMutation({
    mutationFn: () => foro.publicar(sesionId, texto.trim(), pregunta?.id),
    onSuccess: () => { escribir(''); cancelar() },
    onSettled: actualizar,
  })
  useEffect(() => {
    if (pregunta) campo.current?.focus()
  }, [pregunta])
  const invalido = !texto.trim() || (respondiendo && !pregunta)

  return <form className="space-y-3 rounded-lg bg-surface-2 p-3" onSubmit={evento => {
    evento.preventDefault()
    if (!invalido && !publicar.isPending) publicar.mutate()
  }}>
    {respondiendo && <p className="line-clamp-3 border-l-2 border-brand pl-3 text-muted">
      {pregunta ? `En respuesta a ${pregunta.autor} · ${pregunta.texto}` : 'Pregunta eliminada'}
    </p>}
    <Campo etiqueta={respondiendo ? 'Tu respuesta' : 'Tu pregunta'} ayuda="Máximo 2000 caracteres.">
      <textarea ref={campo} required rows={3} maxLength={2000} value={texto} disabled={publicar.isPending}
        onChange={evento => escribir(evento.target.value)}
        className="block w-full rounded-lg border border-muted-3 bg-white p-3 text-base text-ink focus-visible:outline-brand sm:text-sm" />
    </Campo>
    {publicar.isError && <p role="alert" className="text-danger">{mensajeDeError(publicar.error, 'No pudimos publicar el mensaje.')}</p>}
    <div className="flex flex-wrap gap-2">
      <Boton type="submit" disabled={invalido} cargando={publicar.isPending}>
        {respondiendo ? 'Publicar respuesta' : 'Publicar pregunta'}
      </Boton>
      {respondiendo && <Boton variante="secundario" disabled={publicar.isPending} onClick={cancelar}>Cancelar</Boton>}
    </div>
  </form>
}
