import { VistaFormulario } from '@/components/ui/VistaFormulario'
import { useCallback, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Accion, EncabezadoPagina, Tabla } from '@/components/ui/Tabla'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta, horaCorta } from '@/lib/formato'
import { cursos } from '@/servicios/cursos'
import { trabajos, type Entrega, type Trabajo } from '@/servicios/trabajos'

const MAXIMO = 10 * 1024 * 1024
const tarjeta = 'flex flex-col gap-3 rounded-xl border border-line bg-white p-5'

function leerBase64(archivo: File) {
  return new Promise<string>((resolve, reject) => {
    const lector = new FileReader()
    lector.onload = () => resolve(String(lector.result).split(',')[1] ?? '')
    lector.onerror = () => reject(new Error('No pudimos leer el PDF. Selecciónalo de nuevo.'))
    lector.readAsDataURL(archivo)
  })
}

const problemaDe = (archivo: File) => !archivo.name.toLowerCase().endsWith('.pdf') || archivo.size > MAXIMO
  ? 'El trabajo debe ser un PDF de 10 MB como máximo.' : null

/** HU-45 · Figma 14/12: entrega del colegiado y calificación del instructor. */
export function TrabajoPagina() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const cache = useQueryClient()
  const clave = ['trabajo', id, usuario?.id]
  const consulta = useQuery({ queryKey: clave, queryFn: () => trabajos.obtener(id), retry: false })
  const curso = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id) })
  const refrescar = () => cache.invalidateQueries({ queryKey: clave })
  const agremiado = usuario?.rol === 'AGREMIADO'
  const consigna = consulta.data?.consigna

  return <section className="mx-auto max-w-240 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
    <EncabezadoPagina titulo={agremiado ? 'Trabajo del curso' : 'Trabajos'}
      detalle={curso.data && `${curso.data.titulo}${consigna?.obligatorio ? ' · Obligatorio' : ''}`} />
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el trabajo.')} onReintentar={consulta.refetch} />
      : agremiado ? consigna ? <MiTrabajo cursoId={id} consigna={consigna} entrega={consulta.data.miEntrega} alEntregar={refrescar} />
        : <p className="text-sm text-muted">Este curso aún no tiene un trabajo definido.</p>
      : <>
        <Consigna cursoId={id} consigna={consulta.data.consigna} alGuardar={refrescar} />
        <Entregas cursoId={id} datos={consulta.data} alGuardar={refrescar} />
      </>}
  </section>
}

function ElegirArchivo({ cursoId, alEntregar, texto }: { cursoId: string; alEntregar: () => Promise<void>; texto: string }) {
  const [archivo, cambiarArchivo] = useState<File | null>(null)
  const subir = useMutation({
    mutationFn: async (pdf: File) => trabajos.entregar(cursoId, { archivo: pdf.name, contenidoBase64: await leerBase64(pdf) }),
    onSuccess: alEntregar,
  })
  const problema = archivo && problemaDe(archivo)
  const tomar = (nuevo?: File) => { subir.reset(); cambiarArchivo(nuevo ?? null) }
  const soltar = (evento: DragEvent) => { evento.preventDefault(); tomar(evento.dataTransfer.files[0]) }

  if (problema) return <div className="flex flex-col gap-3">
    <Aviso tipo="error" titulo={`No se subió «${archivo.name}»`}>{problema}</Aviso>
    <Boton className="self-end" onClick={() => tomar()}>Elegir otro archivo</Boton>
  </div>

  return <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); if (archivo) subir.mutate(archivo) }}>
    <div onDrop={soltar} onDragOver={e => e.preventDefault()} className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-muted-3 p-5 text-center text-sm text-muted">
      <p>{archivo ? archivo.name : 'Arrastra tu PDF o elige un archivo'}</p>
      <label className="cursor-pointer rounded-lg border border-brand px-4 py-2 font-semibold text-brand hover:bg-brand-soft has-focus-visible:outline-2 has-focus-visible:outline-brand-light">
        {texto}
        <input type="file" accept="application/pdf,.pdf" aria-label="Tu trabajo" className="sr-only" onChange={(e: ChangeEvent<HTMLInputElement>) => tomar(e.target.files?.[0])} />
      </label>
    </div>
    {subir.isError && <Aviso tipo="error" titulo={mensajeDeError(subir.error, 'No pudimos subir tu trabajo.')} />}
    <Boton type="submit" className="self-end" cargando={subir.isPending} disabled={!archivo}>Entregar trabajo</Boton>
  </form>
}

function MiTrabajo({ cursoId, consigna, entrega, alEntregar }: { cursoId: string; consigna: NonNullable<Trabajo['consigna']>; entrega: Entrega | null; alEntregar: () => Promise<void> }) {
  return <div className={tarjeta}>
    <h2 className="font-serif text-xl font-bold whitespace-pre-line text-ink">{consigna.descripcion}</h2>
    {!entrega && <p className="text-sm text-muted">Entrega hasta el {fechaCompleta(consigna.limite)}, 23:59. Solo PDF, máximo 10 MB.</p>}
    {entrega && <div className="flex flex-col items-start gap-1">
      <Etiqueta tono={entrega.calificacion ? 'exito' : 'marca'}>{entrega.calificacion ? 'Calificado' : 'Entregado'}</Etiqueta>
      {!entrega.calificacion && <p className="text-sm text-ink">{entrega.archivo} · enviado el {fechaCompleta(entrega.entregadoEn)}, {horaCorta(entrega.entregadoEn)}</p>}
    </div>}
    {entrega?.calificacion ? <>
      <p className="font-serif text-xl font-bold text-ink">Nota: {entrega.calificacion.nota} de 20</p>
      <Aviso titulo="Comentario del instructor">{entrega.calificacion.comentario || 'Sin comentario.'}</Aviso>
    </> : <>
      {!entrega ? <ElegirArchivo cursoId={cursoId} alEntregar={alEntregar} texto="Elegir archivo" />
      : <>
        <p className="text-sm text-muted">El instructor todavía no lo ha calificado.</p>
        <div className="self-end"><Descargar cursoId={cursoId} entrega={entrega} texto="Ver archivo" /></div>
        <details className="text-sm"><summary className="cursor-pointer font-semibold text-brand">Reemplazar el archivo</summary>
          <div className="mt-3"><ElegirArchivo cursoId={cursoId} alEntregar={alEntregar} texto="Elegir otro archivo" /></div>
        </details>
      </>}
    </>}
  </div>
}

function Descargar({ cursoId, entrega, texto }: { cursoId: string; entrega: Entrega; texto: string }) {
  const bajar = useMutation({
    mutationFn: () => trabajos.archivo(cursoId, entrega.id),
    onSuccess: blob => {
      const url = URL.createObjectURL(blob)
      Object.assign(document.createElement('a'), { href: url, download: entrega.archivo }).click()
      URL.revokeObjectURL(url)
    },
  })
  return <div>
    <button type="button" className="text-sm font-semibold text-brand hover:underline disabled:opacity-60" disabled={bajar.isPending} onClick={() => bajar.mutate()}>{texto}</button>
    {bajar.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(bajar.error, 'No pudimos descargar el archivo.')}</p>}
  </div>
}

function Consigna({ cursoId, consigna, alGuardar }: { cursoId: string; consigna: Trabajo['consigna']; alGuardar: () => Promise<void> }) {
  const guardar = useMutation({ mutationFn: (datos: NonNullable<Trabajo['consigna']>) => trabajos.definir(cursoId, datos), onSuccess: alGuardar })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    guardar.mutate({ descripcion: String(datos.get('descripcion')).trim(), limite: String(datos.get('limite')), obligatorio: datos.has('obligatorio') })
  }
  return <details open={!consigna} className="rounded-xl border border-line bg-white p-4">
    <summary className="cursor-pointer text-sm font-semibold text-brand">{consigna ? 'Editar consigna' : 'Definir el trabajo'}</summary>
    <form onSubmit={enviar} className="mt-3 flex flex-col gap-3">
      <Campo etiqueta="Qué debe entregar el colegiado"><Entrada name="descripcion" defaultValue={consigna?.descripcion} required maxLength={2000} /></Campo>
      <Campo etiqueta="Fecha límite"><Entrada name="limite" type="date" defaultValue={consigna?.limite} required /></Campo>
      <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="obligatorio" defaultChecked={consigna?.obligatorio ?? true} />Obligatorio para completar el curso</label>
      {guardar.isError && <Aviso tipo="error" titulo={mensajeDeError(guardar.error, 'No pudimos guardar la consigna.')} />}
      {guardar.isSuccess && <p role="status" className="text-sm text-success">Consigna guardada.</p>}
      <Boton type="submit" className="self-start" cargando={guardar.isPending}>Guardar consigna</Boton>
    </form>
  </details>
}

type Fila = { id: string; nombre: string; entrega: Entrega | null }

function Calificar({ cursoId, entrega, alGuardar, onCerrar }: { cursoId: string; entrega: Entrega; alGuardar: () => Promise<void>; onCerrar: () => void }) {
  const guardar = useMutation({
    mutationFn: (datos: { nota: number; comentario: string }) => trabajos.calificar(cursoId, entrega.id, datos),
    onSuccess: async () => { await alGuardar(); onCerrar() },
  })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    guardar.mutate({ nota: Number(datos.get('nota')), comentario: String(datos.get('comentario')).trim() })
  }
  return <VistaFormulario titulo="Calificar trabajo" detalle={entrega.agremiado.nombre} seccion={entrega.archivo} acciones={<>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    <Boton type="submit" form="calificar-trabajo" cargando={guardar.isPending}>Guardar calificación</Boton>
  </>}>
    <form id="calificar-trabajo" onSubmit={enviar} className="flex flex-col gap-3 text-sm">
      <p className="text-muted">Entregado el {fechaCompleta(entrega.entregadoEn)}, {horaCorta(entrega.entregadoEn)}</p>
      <Descargar cursoId={cursoId} entrega={entrega} texto="Descargar PDF" />
      <Campo etiqueta="Nota (0 a 20)" obligatorio><Entrada name="nota" type="number" min={0} max={20} step={1} required defaultValue={entrega.calificacion?.nota} data-autofocus /></Campo>
      <label className="flex flex-col gap-1.5 font-semibold text-ink">Comentario
        <textarea name="comentario" rows={3} maxLength={1000} defaultValue={entrega.calificacion?.comentario} className="rounded-lg border border-muted-3 p-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-brand-light" />
      </label>
      {guardar.isError && <Aviso tipo="error" titulo={mensajeDeError(guardar.error, 'No pudimos guardar la nota.')} />}
    </form>
  </VistaFormulario>
}

function Entregas({ cursoId, datos, alGuardar }: { cursoId: string; datos: Trabajo; alGuardar: () => Promise<void> }) {
  const [calificada, calificar] = useState<Entrega | null>(null)
  const cerrar = useCallback(() => calificar(null), [])
  const filas: Fila[] = [
    ...datos.entregas.map(e => ({ id: e.id, nombre: e.agremiado.nombre, entrega: e })),
    ...(datos.sinEntregar ?? []).map(a => ({ id: a.id, nombre: a.nombre, entrega: null })),
  ]
  if (calificada) return <Calificar cursoId={cursoId} entrega={calificada} alGuardar={alGuardar} onCerrar={cerrar} />
  if (!filas.length) return <p className="text-sm text-muted">Aún no hay inscritos ni entregas.</p>
  return <>
    <Tabla etiqueta="Entregas" filas={filas} clave={f => f.id} columnas={[
      { titulo: 'Colegiado', celda: f => f.nombre, principal: true },
      { titulo: 'Entrega', celda: f => f.entrega ? fechaCompleta(f.entrega.entregadoEn) : '—' },
      { titulo: 'Estado', celda: f => !f.entrega ? <Etiqueta>Sin entregar</Etiqueta>
        : <Etiqueta tono={f.entrega.calificacion ? 'exito' : 'marca'}>{f.entrega.calificacion ? 'Calificado' : 'Entregado'}</Etiqueta> },
      { titulo: 'Nota', celda: f => f.entrega?.calificacion?.nota ?? '—' },
      { titulo: 'Acciones', celda: f => f.entrega
        ? <Accion etiqueta={`${f.entrega.calificacion ? 'Editar la nota' : 'Calificar'} de ${f.nombre}`} onClick={() => calificar(f.entrega)}>{f.entrega.calificacion ? 'Editar' : 'Calificar'}</Accion> : '—' },
    ]} />
  </>
}
