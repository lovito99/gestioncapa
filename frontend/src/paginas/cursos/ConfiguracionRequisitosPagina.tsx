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
import { requisitosCurso, type ConfiguracionRequisitos, type RequisitosCurso } from '@/servicios/requisitosCurso'

export function ConfiguracionRequisitosPagina() {
  const { id = '' } = useParams()
  const cache = useQueryClient()
  const clave = ['configuracionRequisitos', id]
  const consulta = useQuery({ queryKey: clave, queryFn: () => requisitosCurso.configuracion(id), retry: false })
  const guardar = useMutation({ mutationFn: (datos: RequisitosCurso) => requisitosCurso.guardar(id, datos), onSuccess: async () => {
    await Promise.all([clave, ['curso', id], ['cursos'], ['requisitosCurso'], ['avance', id]].map(queryKey => cache.invalidateQueries({ queryKey })))
  } })

  return <section className="mx-auto max-w-160 space-y-5 px-4 py-6 sm:py-10">
    <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
    <h1 className="font-serif text-2xl font-bold text-ink">Requisitos para completar el curso</h1>
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga
      mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los requisitos.')} onReintentar={consulta.refetch} /> :
      <Formulario key={id} id={id} datos={consulta.data} guardar={guardar.mutateAsync} />}
  </section>
}

function Formulario({ id, datos, guardar }: { id: string; datos: ConfiguracionRequisitos; guardar: (politica: RequisitosCurso) => Promise<unknown> }) {
  const inicial = datos.requisitos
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
        previoId: String(valores.get('previo') ?? '') || null })
      cambiarGuardado(true)
    } catch (fallo) {
      cambiarError(mensajeDeError(fallo, 'No pudimos guardar los requisitos.'))
    } finally {
      cambiarOcupado(false)
    }
  }

  return <form onSubmit={enviar} onChange={() => cambiarGuardado(false)} className="space-y-5 rounded-xl border border-line bg-white p-5 sm:p-6">
    {datos.fija && <Aviso titulo="Requisitos guardados para la certificación">El curso ya fue evaluado y sus requisitos están fijos.</Aviso>}
    <fieldset disabled={ocupado || datos.fija} className="space-y-5">
      <Campo obligatorio etiqueta={grabado ? 'Porcentaje mínimo de video visto' : 'Porcentaje mínimo de asistencia'}
        ayuda={grabado ? 'Se aplica a cada video obligatorio con reproducción medida. Máximo 90 %.' : 'Se aplica a las sesiones programadas. Máximo 90 %.'}>
        <Entrada name="porcentaje" type="number" min={1} max={90} step={1} required defaultValue={inicial?.porcentaje ?? 80} />
      </Campo>
      <label className="flex items-center gap-3 text-sm font-medium text-ink">
        <input type="checkbox" checked={examen} onChange={evento => cambiarExamen(evento.target.checked)} className="size-4 accent-brand" />
        Exigir un examen oficial
      </label>
      {examen && <Campo obligatorio etiqueta="Nota mínima sobre 20" ayuda={datos.examen ? 'Nota del examen oficial publicado.' : undefined}>
        <Entrada name="nota" type="number" min={0} max={20} step="any" required readOnly={Boolean(datos.examen)}
          defaultValue={datos.examen?.notaMinima ?? inicial?.notaMinima ?? 14} />
      </Campo>}
      <label className="flex items-center gap-3 text-sm font-medium text-ink">
        <input name="documentos" type="checkbox" defaultChecked={inicial?.documentos ?? false} className="size-4 accent-brand" />
        Exigir la revisión de los PDF obligatorios
      </label>
      <Campo etiqueta="Curso previo" ayuda="El colegiado debe completar este curso antes de inscribirse aquí.">
        <Selector name="previo" defaultValue={inicial?.previoId ?? ''}>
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
    {!datos.fija && <Boton type="submit" cargando={ocupado}>Guardar requisitos</Boton>}
  </form>
}
