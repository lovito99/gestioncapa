import { useCallback, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Entrada } from '@/components/ui/Entrada'
import { mensajeDeError } from '@/lib/api'
import { capacidades } from '@/lib/capacidades'
import { cn } from '@/lib/cn'
import { tituloModulo } from '@/lib/tituloModulo'
import { cursos, descargarMaterialPdf, leerPdfBase64 as leerPdf, type MaterialEntrada, type ModuloCurso } from '@/servicios/cursos'

const TIPOS_MATERIAL = [['PDF', 'PDF'], ['ENLACE', 'Enlace'], ['VIDEO', 'Video']] as const

export function ModuloMaterial({ cursoId, modulo, puedeAgregar, children }: { cursoId: string; modulo: ModuloCurso; puedeAgregar: boolean; children?: ReactNode }) {
  const cache = useQueryClient()
  const [tipo, cambiarTipo] = useState<'PDF' | 'ENLACE' | 'VIDEO'>('PDF')
  const [error, cambiarError] = useState('')
  const [ocupado, cambiarOcupado] = useState(false)
  const [descargando, cambiarDescargando] = useState(false)
  const [agregando, cambiarAgregando] = useState(false)
  const [aQuitar, cambiarAQuitar] = useState<ModuloCurso['materiales'][number] | null>(null)
  const quitar = useMutation({
    mutationFn: (materialId: string) => cursos.quitarMaterial(cursoId, modulo.id, materialId),
    onSuccess: async () => {
      cambiarAQuitar(null)
      await cache.invalidateQueries({ queryKey: ['curso', cursoId] })
    },
  })
  const formularioAlta = useId()
  const cerrarAlta = useCallback(() => { cambiarAgregando(false); cambiarError('') }, [])
  const guardar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const formulario = evento.currentTarget
    const datos = new FormData(formulario)
    cambiarError(''); cambiarOcupado(true)
    try {
      const titulo = String(datos.get('titulo') ?? '').trim()
      let entrada: MaterialEntrada
      if (tipo === 'PDF') {
        const archivo = datos.get('archivo')
        if (!(archivo instanceof File) || !archivo.size) throw new Error('Selecciona un archivo PDF.')
        entrada = { titulo, tipo, contenidoBase64: await leerPdf(archivo) }
      } else entrada = { titulo, tipo, url: String(datos.get('url') ?? '').trim() }
      await cursos.material(cursoId, modulo.id, entrada)
      formulario.reset()
      cambiarAgregando(false)
      await cache.invalidateQueries({ queryKey: ['curso', cursoId] })
    } catch (fallo) { cambiarError(fallo instanceof Error ? fallo.message : 'No pudimos agregar el material.') }
    finally { cambiarOcupado(false) }
  }
  const descargar = async (materialId: string) => {
    cambiarError(''); cambiarDescargando(true)
    try {
      await descargarMaterialPdf(cursoId, modulo.id, materialId)
    } catch { cambiarError('No pudimos descargar el PDF. Revisa tu conexión e intenta de nuevo.') }
    finally { cambiarDescargando(false) }
  }
  return <li className="min-w-0 space-y-3 rounded-xl border border-line bg-white p-4 sm:p-6">
    <h3 className="font-serif text-lg font-bold text-ink">{tituloModulo(modulo)}</h3>
    {modulo.materiales.length === 0 ? <p className="text-sm text-muted">Aún no hay material en este módulo.</p> : <ul className="space-y-2">{modulo.materiales.map(material => <li key={material.id}
      className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
      <div className="min-w-0">
        {material.tipo === 'PDF' ? <button type="button" disabled={descargando} aria-label={`Descargar PDF: ${material.titulo}`} className="text-left text-ink hover:text-brand hover:underline" onClick={() => void descargar(material.id)}>{material.titulo}</button> :
          material.url ? <a className="text-ink hover:text-brand hover:underline" href={material.url} target="_blank" rel="noopener noreferrer">{material.titulo} <span className="sr-only">(abre otra pestaña)</span></a> :
            <Link className="text-brand underline" to={`/cursos/${cursoId}/aula`}>Ver en el aula: {material.titulo}</Link>}
        <p className="text-xs text-muted">{TIPOS_MATERIAL.find(([valor]) => valor === material.tipo)?.[1]}</p>
      </div>
      {puedeAgregar && capacidades.quitarMaterial && <button type="button" aria-label={`Quitar ${material.titulo}`}
        className="min-h-10 shrink-0 rounded px-2 text-sm font-semibold text-brand hover:underline" onClick={() => { quitar.reset(); cambiarAQuitar(material) }}>Quitar</button>}
    </li>)}</ul>}
    {puedeAgregar && <div className="flex flex-wrap gap-2">
      <Boton variante="secundario" className="text-brand ring-brand" aria-label={`Agregar material a ${modulo.titulo}`}
        onClick={() => { cambiarError(''); cambiarTipo('PDF'); cambiarAgregando(true) }}>+ Agregar material</Boton>
      {children}
    </div>}
    {error && !agregando && <p role="alert" className="text-danger">{error}</p>}
    <Dialogo abierto={puedeAgregar && agregando} onCerrar={cerrarAlta} titulo="Agregar material"
      acciones={<>
        <Boton variante="secundario" className="bg-transparent text-brand ring-0 hover:bg-brand-soft" disabled={ocupado} onClick={cerrarAlta}>Cancelar</Boton>
        <Boton type="submit" form={formularioAlta} cargando={ocupado}>Agregar</Boton>
      </>}>
      <form id={formularioAlta} onSubmit={e => void guardar(e)}>
        <fieldset disabled={ocupado} className="grid min-w-0 gap-3">
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-ink">Tipo</legend>
            <div className="grid grid-cols-3 gap-2">{TIPOS_MATERIAL.map(([valor, texto]) => <label key={valor}
              className={cn('flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm text-ink', tipo === valor ? 'border-brand bg-brand-soft' : 'border-line')}>
              <input type="radio" name="tipo" value={valor} checked={tipo === valor} onChange={() => cambiarTipo(valor)} className="accent-brand" />{texto}
            </label>)}</div>
          </fieldset>
          <Campo etiqueta="Título" obligatorio><Entrada name="titulo" required maxLength={160} data-autofocus /></Campo>
          {tipo === 'PDF' ? <Campo etiqueta="Archivo" obligatorio ayuda="PDF de hasta 5 MB."><Entrada className="h-auto min-h-11 py-2 sm:h-auto" name="archivo" type="file" accept="application/pdf,.pdf" required /></Campo>
            : <Campo etiqueta="URL HTTPS" obligatorio><Entrada name="url" type="url" pattern="https://.*" maxLength={2048} required placeholder="https://…" /></Campo>}
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </form>
    </Dialogo>
    <Dialogo abierto={!!aQuitar} onCerrar={() => cambiarAQuitar(null)} titulo="¿Quitar este material?"
      acciones={<>
        <Boton variante="secundario" data-autofocus onClick={() => cambiarAQuitar(null)}>Cancelar</Boton>
        <Boton variante="peligro" cargando={quitar.isPending} onClick={() => aQuitar && quitar.mutate(aQuitar.id)}>Quitar material</Boton>
      </>}>
      <p>«{aQuitar?.titulo}» dejará de estar disponible para los participantes del curso.</p>
      {quitar.isError && <p role="alert" className="mt-2 text-danger">{mensajeDeError(quitar.error, 'No pudimos quitar el material.')}</p>}
    </Dialogo>
  </li>
}
