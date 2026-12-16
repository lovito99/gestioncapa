import { VistaFormulario } from '@/components/ui/VistaFormulario'
import { useCallback, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Accion, EncabezadoPagina, Tabla } from '@/components/ui/Tabla'
import { mensajeDeError } from '@/lib/api'
import { categorias, type Clasificacion } from '@/servicios/categorias'

const panel = 'flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-white p-5'
const cursosDe = (n: number) => `${n} ${n === 1 ? 'curso' : 'cursos'}`

function useRefrescar() {
  const cache = useQueryClient()
  return () => cache.invalidateQueries({ queryKey: ['categorias'] })
}

/** Alta de una categoría o de una etiqueta. */
function Alta({ tipo, etiqueta, boton }: { tipo: Clasificacion['tipo']; etiqueta: string; boton: string }) {
  const refrescar = useRefrescar()
  const crear = useMutation({ mutationFn: categorias.crear, onSuccess: refrescar })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const formulario = evento.currentTarget
    crear.mutate({ nombre: String(new FormData(formulario).get('nombre')).trim(), tipo }, { onSuccess: () => formulario.reset() })
  }
  return <form onSubmit={enviar} className="flex flex-col gap-2">
    <Campo etiqueta={etiqueta}><Entrada name="nombre" required maxLength={80} placeholder="Nombre" /></Campo>
    {crear.isError && <Aviso tipo="error" titulo={mensajeDeError(crear.error, 'No pudimos crearla.')} />}
    <Boton type="submit" cargando={crear.isPending} className="self-end">{boton}</Boton>
  </form>
}

function DialogoRenombrar({ categoria, onCerrar }: { categoria: Clasificacion; onCerrar: () => void }) {
  const refrescar = useRefrescar()
  const renombrar = useMutation({ mutationFn: (nombre: string) => categorias.renombrar(categoria.id, nombre), onSuccess: async () => { await refrescar(); onCerrar() } })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    renombrar.mutate(String(new FormData(evento.currentTarget).get('nombre')).trim())
  }
  return <VistaFormulario titulo="Categorías y etiquetas" seccion="Editar categoría" acciones={<>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    <Boton type="submit" form="editar-categoria" cargando={renombrar.isPending}>Guardar</Boton>
  </>}>
    <form id="editar-categoria" onSubmit={enviar} className="flex flex-col gap-3">
      <Campo etiqueta="Nombre"><Entrada name="nombre" defaultValue={categoria.nombre} required maxLength={80} data-autofocus /></Campo>
      {renombrar.isError && <Aviso tipo="error" titulo={mensajeDeError(renombrar.error, 'No pudimos guardarla.')} />}
    </form>
  </VistaFormulario>
}

/** Con cursos activos, hay que moverlos a otra categoría antes de eliminarla. */
function DialogoReasignar({ categoria, otras, onCerrar }: { categoria: Clasificacion; otras: Clasificacion[]; onCerrar: () => void }) {
  const refrescar = useRefrescar()
  const [destino, elegir] = useState('')
  const eliminar = useMutation({ mutationFn: () => categorias.eliminar(categoria.id, destino), onSuccess: async () => { await refrescar(); onCerrar() } })
  return <VistaFormulario titulo="Categorías y etiquetas" seccion={`No se puede eliminar «${categoria.nombre}»`} acciones={<>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    <Boton cargando={eliminar.isPending} disabled={!destino} onClick={() => eliminar.mutate()}>Reasignar y eliminar</Boton>
  </>}>
    <Aviso tipo="advertencia" titulo={`Tiene ${cursosDe(categoria.cursos)} activos`}>Asigna otra categoría a esos cursos para eliminarla.</Aviso>
    <Campo etiqueta={`Mover los ${cursosDe(categoria.cursos)} a`} obligatorio>
      <Selector value={destino} onChange={e => elegir(e.target.value)} data-autofocus>
        <option value="">Elige una categoría</option>
        {otras.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
      </Selector>
    </Campo>
    {eliminar.isError && <Aviso tipo="error" titulo={mensajeDeError(eliminar.error, 'No pudimos eliminarla.')} />}
  </VistaFormulario>
}

/** HU-15 · Figma 14/12: categorías y etiquetas en dos paneles. */
export function CategoriasPagina() {
  const consulta = useQuery({ queryKey: ['categorias'], queryFn: categorias.listar })
  const refrescar = useRefrescar()
  const eliminar = useMutation({ mutationFn: (id: string) => categorias.eliminar(id), onSuccess: refrescar })
  const [editada, editar] = useState<Clasificacion | null>(null)
  const [enUso, reasignar] = useState<Clasificacion | null>(null)
  const cerrarEdicion = useCallback(() => editar(null), [])
  const cerrarReasignacion = useCallback(() => reasignar(null), [])
  const lista = consulta.data ?? []
  const deCategoria = lista.filter(c => c.tipo === 'CATEGORIA')

  return <section className="mx-auto max-w-300 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    {editada ? <DialogoRenombrar categoria={editada} onCerrar={cerrarEdicion} />
    : enUso ? <DialogoReasignar categoria={enUso} otras={deCategoria.filter(c => c.id !== enUso.id)} onCerrar={cerrarReasignacion} />
    : <>
    <EncabezadoPagina titulo="Categorías y etiquetas" detalle="Sirven para ordenar y filtrar el catálogo." />
    {eliminar.isError && <Aviso tipo="error" titulo={mensajeDeError(eliminar.error, 'No pudimos eliminarla.')} />}
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar las categorías.')} onReintentar={consulta.refetch} /> :
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section aria-labelledby="titulo-categorias" className={panel}>
          <h2 id="titulo-categorias" className="font-serif text-xl font-bold text-ink">Categorías</h2>
          <Alta tipo="CATEGORIA" etiqueta="Nueva categoría" boton="Agregar categoría" />
          <Tabla etiqueta="Categorías" filas={deCategoria} clave={c => c.id} columnas={[
            { titulo: 'Categoría', celda: c => c.nombre, principal: true },
            { titulo: 'Cursos activos', celda: c => c.cursos },
            { titulo: 'Acciones', celda: c => <>
              <Accion etiqueta={`Editar ${c.nombre}`} onClick={() => editar(c)}>Editar</Accion>
              <Accion etiqueta={`Eliminar ${c.nombre}`} onClick={() => c.cursos > 0 ? reasignar(c) : eliminar.mutate(c.id)}>Eliminar</Accion>
            </> },
          ]} />
        </section>
        <section aria-labelledby="titulo-etiquetas" className={panel}>
          <h2 id="titulo-etiquetas" className="font-serif text-xl font-bold text-ink">Etiquetas</h2>
          <Alta tipo="ETIQUETA" etiqueta="Nueva etiqueta" boton="Agregar etiqueta" />
          <ul className="flex flex-wrap gap-2">{lista.filter(c => c.tipo === 'ETIQUETA').map(c => <li key={c.id} className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-sm text-brand">
            {c.nombre}
            <button type="button" aria-label={`Eliminar ${c.nombre}`} onClick={() => eliminar.mutate(c.id)} className="rounded-full p-0.5 hover:bg-white"><X className="size-3.5" aria-hidden /></button>
          </li>)}</ul>
        </section>
      </div>}
    </>}
  </section>
}
