import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { capacidades } from '@/lib/capacidades'
import { cursos } from '@/servicios/cursos'
import { requisitosCurso, type ConfiguracionRequisitos, type RequisitosCurso } from '@/servicios/requisitosCurso'

export function ConfiguracionRequisitosPagina() {
  const { id = '' } = useParams()
  const cache = useQueryClient()
  const clave = ['configuracionRequisitos', id]
  const consulta = useQuery({ queryKey: clave, queryFn: () => requisitosCurso.configuracion(id), retry: false })
  const curso = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id) })
  const guardar = useMutation({ mutationFn: (datos: RequisitosCurso) => requisitosCurso.guardar(id, datos), onSuccess: async () => {
    await Promise.all([clave, ['curso', id], ['cursos'], ['requisitosCurso'], ['trabajos', id], ['avance', id]].map(queryKey => cache.invalidateQueries({ queryKey })))
  } })

  return <section className="mx-auto max-w-160 space-y-5 px-4 py-6 sm:py-10">
    <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
    <div>
      <h1 className="font-serif text-2xl font-bold text-ink">Requisitos para completar</h1>
      {curso.data && <p className="mt-1 text-sm text-muted wrap-anywhere">{curso.data.titulo}</p>}
    </div>
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga
      mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los requisitos.')} onReintentar={consulta.refetch} /> :
      <Formulario key={id} id={id} datos={consulta.data} guardar={guardar.mutateAsync} />}
  </section>
}

function Formulario({ id, datos, guardar }: { id: string; datos: ConfiguracionRequisitos; guardar: (politica: RequisitosCurso) => Promise<unknown> }) {
  const inicial = datos.requisitos
  const [trabajo, cambiarTrabajo] = useState(Boolean(inicial?.trabajo))
  const [examen, cambiarExamen] = useState(inicial ? inicial.notaMinima !== null : datos.examen !== null)
  const [ocupado, cambiarOcupado] = useState(false)
  const [guardado, cambiarGuardado] = useState(false)
  const [error, cambiarError] = useState('')
  const grabado = datos.modalidad === 'GRABADO'

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valores = new FormData(evento.currentTarget)
    cambiarError(''); cambiarGuardado(false); cambiarOcupado(true)
    try {
      await guardar({ porcentaje: Number(valores.get('porcentaje')), documentos: valores.has('documentos'),
        notaMinima: examen ? datos.examen?.notaMinima ?? Number(valores.get('nota')) : null,
        trabajo: datos.trabajoFijo ? inicial?.trabajo ?? null : trabajo ? {
          plazo: new Date(String(valores.get('plazoTrabajo')) + '-05:00').toISOString(),
          notaMinima: Number(valores.get('notaTrabajo')),
        } : null,
        // El backend actual rechaza campos desconocidos: solo se envía cuando lo soporta.
        ...((capacidades.asistenciaSesion || capacidades.inscripcionTardia) && !grabado && { justificacionesMaximas: Number(valores.get('justificaciones')) }),
        previoId: datos.previoAdministrado ? datos.previoId : String(valores.get('previo') ?? '') || null })
      cambiarGuardado(true)
    } catch (fallo) {
      cambiarError(mensajeDeError(fallo, 'No pudimos guardar los requisitos.'))
    } finally {
      cambiarOcupado(false)
    }
  }

  return <form onSubmit={enviar} onChange={() => cambiarGuardado(false)} className="space-y-5 rounded-xl border border-line bg-white p-5 sm:p-6">
    <h2 className="font-serif text-xl font-bold text-ink">Requisitos para completar el curso</h2>
    {datos.fija && <Aviso titulo="Requisitos guardados para la certificación">El curso ya fue evaluado y sus requisitos están fijos.</Aviso>}
    <fieldset disabled={ocupado || datos.fija} className="space-y-5">
      <Campo obligatorio etiqueta={grabado ? 'Video visto mínimo (%)' : 'Asistencia mínima (%)'}
        ayuda={grabado ? 'Por defecto 80 %. Máximo 90 %. Se aplica a cada video obligatorio con reproducción medida.' : 'Por defecto 80 %. Máximo 90 %. Se aplica a las sesiones programadas.'}>
        <Entrada name="porcentaje" type="number" min={1} max={90} step={1} required defaultValue={inicial?.porcentaje ?? 80} />
      </Campo>
      <label className="flex items-center gap-3 text-sm font-medium text-ink">
        <input type="checkbox" checked={examen} onChange={evento => cambiarExamen(evento.target.checked)} className="size-4 accent-brand" />
        Tiene examen con nota mínima
      </label>
      {examen && <Campo obligatorio etiqueta="Nota mínima del examen" ayuda={datos.examen ? 'Sobre 20. Es la nota del examen oficial publicado.' : 'Sobre 20.'}>
        <Entrada name="nota" type="number" min={0} max={20} step="any" required readOnly={Boolean(datos.examen)}
          defaultValue={datos.examen?.notaMinima ?? inicial?.notaMinima ?? 14} />
      </Campo>}
      <label className="flex items-center gap-3 text-sm font-medium text-ink">
        <input name="documentos" type="checkbox" defaultChecked={inicial?.documentos ?? false} className="size-4 accent-brand" />
        Pide documentos obligatorios
      </label>
      {(capacidades.asistenciaSesion || capacidades.inscripcionTardia) && !grabado && <Campo etiqueta="Justificaciones que no cuentan como falta" ayuda="Las que pasen este tope cuentan como falta. Las justificadas no suman horas.">
        <Entrada name="justificaciones" type="number" min={0} max={20} step={1} required defaultValue={inicial?.justificacionesMaximas ?? 1} />
      </Campo>}
      <fieldset disabled={datos.trabajoFijo} className="min-w-0 space-y-3">
        <label className="flex items-center gap-3 text-sm font-medium text-ink">
          <input type="checkbox" checked={trabajo} onChange={evento => cambiarTrabajo(evento.target.checked)} className="size-4 accent-brand" />
          Trabajo final obligatorio
        </label>
        {trabajo && <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Campo obligatorio etiqueta="Plazo de entrega (hora de Lima)">
            <Entrada name="plazoTrabajo" type="datetime-local" required className="min-w-0"
              defaultValue={inicial?.trabajo ? new Date(Date.parse(inicial.trabajo.plazo) - 5 * 3600000).toISOString().slice(0, 16) : ''} />
          </Campo>
          <Campo obligatorio etiqueta="Nota mínima del trabajo" ayuda="Sobre 20, independiente del examen.">
            <Entrada name="notaTrabajo" type="number" min={0} max={20} step="0.01" required defaultValue={inicial?.trabajo?.notaMinima ?? 14} />
          </Campo>
        </div>}
      </fieldset>
      {trabajo && !datos.trabajoFijo && <p className="text-sm text-muted">
        El plazo y la nota mínima quedarán fijos con la primera entrega.
        {!grabado && ' Deja tiempo para calificar y cerrar el curso dentro de los siete días siguientes a la última sesión.'}
      </p>}
      {datos.trabajoFijo && <p className="text-sm text-muted">El plazo y la nota mínima están fijos porque ya hay entregas.</p>}
      <Campo etiqueta="Curso previo" ayuda={datos.previoAdministrado ? 'El administrador gestiona este vínculo.' : 'El colegiado debe completar este curso antes de inscribirse aquí.'}>
        <Selector name="previo" disabled={datos.previoAdministrado} defaultValue={datos.previoId ?? inicial?.previoId ?? ''}>
          <option value="">Ninguno</option>
          {datos.disponibles.map(curso => <option key={curso.id} value={curso.id}>{curso.titulo}</option>)}
        </Selector>
      </Campo>
    </fieldset>
    <div className="space-y-2 text-sm text-muted">
      <p>PDF obligatorios preparados: {datos.documentos.length}.</p>
      {datos.documentos.length > 0 && <ul className="list-disc pl-5">{datos.documentos.map(pdf => <li key={pdf.id}>{pdf.titulo}</li>)}</ul>}
      <Link to={`/instructor/cursos/${id}/contenido`} className="font-semibold text-brand underline">Gestionar documentos y videos</Link>
    </div>
    {error && <Aviso tipo="error" titulo="Requisitos sin guardar">{error}</Aviso>}
    {guardado && <p role="status" className="text-sm font-medium text-success">Requisitos guardados.</p>}
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <Link to={`/cursos/${id}`} className="inline-flex h-10 items-center justify-center rounded-lg px-5 text-sm font-semibold text-brand hover:bg-brand-soft">Cancelar</Link>
      {!datos.fija && <Boton type="submit" cargando={ocupado}>Guardar requisitos</Boton>}
    </div>
  </form>
}
