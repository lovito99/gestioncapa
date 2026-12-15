import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { fechaCompleta, horaCorta } from '@/lib/formato'
import { trabajos, type Entrega } from '@/servicios/trabajos'

type Props = { cursoId: string; usuarioId: string; docente: boolean; cerrado: boolean }
const fecha = (iso: string) => `${fechaCompleta(iso)}, ${horaCorta(iso)}`

export function TrabajoFinal({ cursoId, usuarioId, docente, cerrado }: Props) {
  const cache = useQueryClient()
  const clave = ['trabajos', cursoId, usuarioId]
  const consulta = useQuery({ queryKey: clave, queryFn: () => trabajos.consultar(cursoId) })
  const actualizar = async () => {
    await Promise.all([clave, ['requisitosCurso', cursoId], ['configuracionRequisitos', cursoId]].map(queryKey =>
      cache.invalidateQueries({ queryKey })))
  }

  if (consulta.isPending) return <Cargando texto="Consultando trabajo final…" />
  if (consulta.isError) return <ErrorCarga mensaje="No pudimos consultar el trabajo final." onReintentar={consulta.refetch} />
  const { trabajo, entregas } = consulta.data
  if (!trabajo) return null
  return <section aria-label="Trabajo final" className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-5">
    <header className="space-y-1">
      <h2 className="font-serif text-lg font-bold text-ink">Trabajo final obligatorio</h2>
      <p className="text-sm text-ink">Entrega hasta el {fecha(trabajo.plazo)} (hora de Lima).</p>
      <p className="text-sm text-muted">Nota mínima de {trabajo.notaMinima}/20.</p>
    </header>
    {!entregas.length && (docente ? <p className="text-sm text-muted">Aún no hay entregas.</p> :
      cerrado || trabajo.vencido ? <p className="text-sm text-warning">El plazo de entrega terminó.</p> :
        <SubirTrabajo cursoId={cursoId} actualizar={actualizar} />)}
    {entregas.map(entrega => <TrabajoEntregado key={entrega.usuarioId} cursoId={cursoId} entrega={entrega}
      docente={docente} actualizar={actualizar} />)}
  </section>
}

type Accion = { cursoId: string; actualizar: () => Promise<void> }

function SubirTrabajo({ cursoId, actualizar }: Accion) {
  const subir = useMutation({ mutationFn: (archivo: File) => trabajos.entregar(cursoId, archivo), onSuccess: actualizar })
  return <form className="space-y-3" onSubmit={evento => {
    evento.preventDefault()
    const archivo = new FormData(evento.currentTarget).get('trabajo')
    if (archivo instanceof File) subir.mutate(archivo)
  }}>
    <Campo etiqueta="Archivo del trabajo" obligatorio ayuda="Un PDF de hasta 5 MB. Puedes entregarlo una sola vez.">
      <Entrada type="file" accept=".pdf,application/pdf" name="trabajo" required disabled={subir.isPending}
        className="h-auto min-h-11 max-w-full py-2 sm:h-auto" onChange={() => subir.reset()} />
    </Campo>
    {subir.isError && <p role="alert" className="text-sm text-danger">{subir.error.message}</p>}
    <Boton type="submit" cargando={subir.isPending}>Entregar trabajo</Boton>
  </form>
}

function TrabajoEntregado({ cursoId, docente, entrega, actualizar }: Accion & { docente: boolean; entrega: Entrega }) {
  const descargar = useMutation({ mutationFn: () => trabajos.descargar(cursoId, entrega.usuarioId) })
  const calificar = useMutation({
    mutationFn: (datos: FormData) => trabajos.calificar(cursoId, entrega.usuarioId, Number(datos.get('nota')), String(datos.get('comentario'))),
    onSuccess: actualizar,
  })
  const calificado = entrega.estado === 'CALIFICADO'
  return <article className="space-y-3 border-t border-line pt-4 text-sm">
    {docente && <h3 className="font-semibold text-ink">{entrega.nombre}</h3>}
    <p role="status" className="font-medium text-success">{calificado ? 'Calificado' : 'Entregado'} · {fecha(entrega.calificadoEn ?? entrega.entregadoEn)}</p>
    <Boton variante="secundario" cargando={descargar.isPending} onClick={() => descargar.mutate()}>Descargar PDF</Boton>
    {descargar.isError && <p role="alert" className="text-danger">No pudimos descargar el trabajo. Intenta de nuevo.</p>}
    {calificado ? <div className="space-y-2 rounded-lg bg-surface-2 p-4">
      <p className="font-semibold text-ink">Nota del trabajo · {entrega.nota}/20</p>
      <p className="whitespace-pre-wrap text-ink">{entrega.comentario}</p>
    </div> : docente && <form className="space-y-3" onSubmit={evento => {
      evento.preventDefault()
      calificar.mutate(new FormData(evento.currentTarget))
    }}>
      <Campo etiqueta="Nota sobre 20" obligatorio>
        <Entrada name="nota" type="number" min={0} max={20} step="0.01" required />
      </Campo>
      <Campo etiqueta="Comentario para el colegiado" obligatorio ayuda="Revisa la nota y el comentario antes de guardar. La calificación es definitiva.">
        <textarea name="comentario" required maxLength={2000} rows={3}
          className="w-full rounded-lg border border-line-2 p-3 text-base text-ink focus-visible:outline-brand" />
      </Campo>
      {calificar.isError && <p role="alert" className="text-danger">{calificar.error.message}</p>}
      <Boton type="submit" cargando={calificar.isPending}>Guardar calificación</Boton>
    </form>}
  </article>
}
