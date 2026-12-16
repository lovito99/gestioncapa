import { VistaFormulario } from '@/components/ui/VistaFormulario'
import { useCallback, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { esApiError, mensajeDeError } from '@/lib/api'
import { fechaConAnio, fechaCompleta, horaCorta } from '@/lib/formato'
import { cursos } from '@/servicios/cursos'
import { foro, type Mensaje } from '@/servicios/foro'

/** HU-25 · Figma 14/12: foro de preguntas por sesión. */
export function ForoPagina() {
  const { id = '' } = useParams()
  const curso = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id) })
  const [elegida, elegir] = useState('')
  const { usuario } = useAuth()
  const sesiones = curso.data?.sesiones ?? []
  const sesionId = elegida || sesiones[0]?.id || ''
  const nombreDe = (i: number) => sesiones[i]?.nombre.trim() || `Sesión ${i + 1}`
  const actual = sesiones.findIndex(s => s.id === sesionId)
  const sinAcceso = usuario?.rol === 'AGREMIADO' && curso.data?.inscrito === false

  return <section className="mx-auto max-w-240 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
    <header>
      <h1 className="font-serif text-2xl font-bold text-ink">Foro de la sesión</h1>
      {curso.data && actual >= 0 && <p className="mt-1 text-sm text-muted">{nombreDe(actual)} · {curso.data.titulo}</p>}
    </header>
    {curso.isPending ? <Cargando /> : curso.isError ? <ErrorCarga mensaje={mensajeDeError(curso.error, 'No pudimos cargar el curso.')} onReintentar={curso.refetch} /> :
      !sesiones.length ? <p className="text-sm text-muted">El foro se habilita cuando el curso tiene sesiones.</p>
      : sinAcceso ? <Hilo cursoId={id} sesionId={sesionId} /> : <>
        <Campo etiqueta="Sesión"><Selector value={sesionId} onChange={e => elegir(e.target.value)}>
          {sesiones.map((s, i) => <option key={s.id} value={s.id}>{nombreDe(i)} · {fechaConAnio(s.fecha)}</option>)}
        </Selector></Campo>
        <Hilo key={sesionId} cursoId={id} sesionId={sesionId} />
      </>}
  </section>
}

function Hilo({ cursoId, sesionId }: { cursoId: string; sesionId: string }) {
  const { usuario } = useAuth()
  const cache = useQueryClient()
  const clave = ['foro', cursoId, sesionId, usuario?.id]
  const consulta = useQuery({ queryKey: clave, queryFn: () => foro.listar(cursoId, sesionId), retry: false })
  const refrescar = () => cache.invalidateQueries({ queryKey: clave })
  const [porEliminar, elegirEliminar] = useState<Mensaje | null>(null)
  const [respondiendo, responder] = useState('')
  const cerrar = useCallback(() => elegirEliminar(null), [])
  const eliminar = useMutation({ mutationFn: (mensajeId: string) => foro.eliminar(cursoId, sesionId, mensajeId), onSuccess: async () => { await refrescar(); cerrar() } })
  const esAdmin = usuario?.rol === 'ADMIN'
  const responde = usuario?.rol === 'INSTRUCTOR' || esAdmin
  const quitar = esAdmin ? elegirEliminar : undefined

  if (consulta.isPending) return <Cargando texto="Cargando preguntas…" />
  if (esApiError(consulta.error, 'NO_INSCRITO')) return <section className="flex max-w-140 flex-col gap-3 rounded-xl border border-line bg-white p-5">
    <h2 className="font-serif text-xl font-bold text-ink">No puedes publicar en este foro</h2>
    <Aviso tipo="advertencia" titulo="El foro es solo para inscritos">Inscríbete en el curso para hacer preguntas.</Aviso>
    <Link to={`/cursos/${cursoId}`} className="inline-flex h-10 items-center self-end rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-ink">Ver el curso</Link>
  </section>
  if (porEliminar) return <VistaFormulario titulo="" seccion="¿Eliminar este comentario?" acciones={<>
    <Boton variante="secundario" onClick={cerrar}>Cancelar</Boton>
    <Boton variante="peligro" cargando={eliminar.isPending} onClick={() => eliminar.mutate(porEliminar.id)}>Eliminar</Boton>
  </>}>
    <p className="text-sm text-muted">Dejará de verse para todos.</p>
    <div className="rounded-lg border border-line p-3"><Texto mensaje={porEliminar} /></div>
    {eliminar.isError && <Aviso tipo="error" titulo={mensajeDeError(eliminar.error, 'No pudimos eliminar el comentario.')} />}
  </VistaFormulario>
  if (consulta.isError) return <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el foro.')} onReintentar={consulta.refetch} />

  return <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5">
    <h2 className="font-serif text-xl font-bold text-ink">Preguntas</h2>
    {!responde && <Escribir etiqueta="Tu pregunta" ayuda="Escribe tu duda sobre esta sesión" boton="Publicar pregunta"
      enviar={async texto => { await foro.preguntar(cursoId, sesionId, texto); await refrescar() }} />}
    {!consulta.data.length ? <p className="text-sm text-muted">Aún no hay preguntas en esta sesión.</p> :
      <ul className="space-y-3">{consulta.data.map(pregunta => <li key={pregunta.id} className="space-y-3 rounded-lg border border-line p-4">
        <Texto mensaje={pregunta} quitar={quitar} />
        {pregunta.respuestas.length > 0 && <ul className="space-y-3 border-l-2 border-line pl-4">
          {pregunta.respuestas.map(r => <li key={r.id}><Texto mensaje={r} quitar={quitar} /></li>)}
        </ul>}
        {responde && (respondiendo === pregunta.id
          ? <Escribir etiqueta="Tu respuesta" ayuda="Escribe la respuesta" boton="Publicar respuesta"
              enviar={async texto => { await foro.responder(cursoId, sesionId, pregunta.id, texto); await refrescar(); responder('') }} />
          : <button type="button" className="text-sm font-semibold text-brand hover:underline" onClick={() => responder(pregunta.id)}>Responder</button>)}
      </li>)}</ul>}
  </div>
}

function Texto({ mensaje, quitar }: { mensaje: Mensaje; quitar?: (mensaje: Mensaje) => void }) {
  return <div className="space-y-1">
    <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
      <span className="font-semibold text-ink">{mensaje.autor.nombre}</span>
      {mensaje.autor.rol === 'INSTRUCTOR' && <Etiqueta tono="marca">Instructor</Etiqueta>}
      <time dateTime={mensaje.creadoEn}>{fechaCompleta(mensaje.creadoEn)}, {horaCorta(mensaje.creadoEn)}</time>
    </p>
    <p className="text-sm whitespace-pre-line text-ink">{mensaje.texto}</p>
    {quitar && <button type="button" className="text-sm font-semibold text-brand hover:underline" aria-label={`Eliminar comentario de ${mensaje.autor.nombre}`} onClick={() => quitar(mensaje)}>Eliminar comentario</button>}
  </div>
}

function Escribir({ etiqueta, ayuda, boton, enviar }: { etiqueta: string; ayuda: string; boton: string; enviar: (texto: string) => Promise<void> }) {
  const accion = useMutation({ mutationFn: enviar })
  function publicar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const formulario = evento.currentTarget
    accion.mutate(String(new FormData(formulario).get('texto')).trim(), { onSuccess: () => formulario.reset() })
  }
  return <form onSubmit={publicar} className="flex flex-col gap-2">
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
      {etiqueta}
      <textarea name="texto" required maxLength={1000} rows={2} placeholder={ayuda} className="rounded-lg border border-muted-3 p-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-brand-light" />
    </label>
    {accion.isError && <Aviso tipo="error" titulo={mensajeDeError(accion.error, 'No pudimos publicar el mensaje.')} />}
    <Boton type="submit" cargando={accion.isPending} className="self-end">{boton}</Boton>
  </form>
}
