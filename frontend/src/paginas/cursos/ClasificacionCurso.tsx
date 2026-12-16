import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { esApiError, mensajeDeError } from '@/lib/api'
import { cursos, type Clasificacion } from '@/servicios/cursos'

type Props = {
  valor: Clasificacion
  cambiar: (valor: Clasificacion) => void
  error?: string
  cerrado: boolean
  categoriaGuardada?: string
}

const titulos = { categorias: 'Nueva categoría', etiquetas: 'Nueva etiqueta', eliminar: 'Eliminar categoría' }
type Accion = keyof typeof titulos

export function ClasificacionCurso({ valor, cambiar, error, cerrado, categoriaGuardada }: Props) {
  const cache = useQueryClient()
  const opciones = useQuery({ queryKey: ['cursos', 'opciones'], queryFn: cursos.opciones, enabled: !cerrado })
  const [accion, elegir] = useState<Accion | null>(null)
  const [nombre, escribir] = useState('')
  const { categoria, etiquetas } = valor
  const alternar = (nombre: string) => cambiar({ categoria, etiquetas: etiquetas.includes(nombre)
    ? etiquetas.filter(e => e !== nombre) : [...etiquetas, nombre] })

  const guardar = useMutation({
    mutationFn: async (tipo: Accion) => {
      if (tipo === 'eliminar') {
        await cursos.eliminarCategoria(categoria)
        return categoriaGuardada ?? ''
      }
      return (await cursos.crearOpcion(tipo, nombre.trim())).nombre
    },
    onSuccess: async (nuevo, tipo) => {
      await cache.invalidateQueries({ queryKey: ['cursos'] })
      if (tipo === 'etiquetas') alternar(nuevo)
      else cambiar({ categoria: nuevo, etiquetas })
      elegir(null)
    },
  })

  if (cerrado) return <p className="text-sm text-muted">Clasificación guardada · {[categoria, ...etiquetas].join(' · ')}</p>
  if (opciones.isPending) return <Cargando texto="Cargando categorías y etiquetas…" />
  if (opciones.isError) return <ErrorCarga mensaje="No pudimos cargar las categorías y etiquetas." onReintentar={opciones.refetch} />
  const mensaje = esApiError(guardar.error) && guardar.error.fields.nombre || mensajeDeError(guardar.error, 'No pudimos completar la operación.')
  const abrir = (tipo: Accion) => { guardar.reset(); escribir(''); elegir(tipo) }
  const cerrar = () => { if (!guardar.isPending) elegir(null) }
  const enlace = 'min-h-10 text-sm font-semibold text-brand hover:underline'

  return <div className="flex min-w-0 flex-col gap-3">
    <Campo etiqueta="Categoría" obligatorio error={error}>
      <Selector value={categoria} estado={error ? 'error' : 'normal'} onChange={e => cambiar({ categoria: e.target.value, etiquetas })}>
        <option value="" disabled>Selecciona una categoría</option>
        {categoria && !opciones.data.categorias.includes(categoria) && <option value={categoria}>{categoria}</option>}
        {opciones.data.categorias.map(c => <option key={c} value={c}>{c}</option>)}
      </Selector>
    </Campo>
    <div className="flex flex-wrap gap-x-5">
      <button type="button" className={enlace} onClick={() => abrir('categorias')}>Nueva categoría</button>
      {categoria && <button type="button" className={enlace + ' text-danger'} onClick={() => abrir('eliminar')}>Eliminar categoría</button>}
    </div>
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-ink-2">Etiquetas</legend>
      <p className="text-xs text-muted">«Gratuito» se aplica automáticamente cuando el costo es cero.</p>
      <div className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto">
        {opciones.data.etiquetas.map(e => <label key={e} className="flex max-w-full cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm has-checked:border-brand has-checked:bg-brand-soft">
          <input type="checkbox" className="size-4 shrink-0 accent-brand" checked={etiquetas.includes(e)} onChange={() => alternar(e)} />
          {e}
        </label>)}
      </div>
      <button type="button" className={enlace} onClick={() => abrir('etiquetas')}>Nueva etiqueta</button>
    </fieldset>
    {accion && <Dialogo abierto titulo={titulos[accion]} onCerrar={cerrar} acciones={<>
      <Boton variante="secundario" onClick={cerrar} disabled={guardar.isPending}>Cancelar</Boton>
      <Boton variante={accion === 'eliminar' ? 'peligro' : 'primario'} cargando={guardar.isPending}
        disabled={accion !== 'eliminar' && !nombre.trim()} onClick={() => guardar.mutate(accion)}>
        {accion === 'eliminar' ? 'Eliminar' : 'Crear'}
      </Boton>
    </>}>
      {accion === 'eliminar'
        ? <p className="wrap-anywhere">¿Eliminar «{categoria}» de las categorías disponibles?</p>
        : <Campo etiqueta="Nombre"><Entrada data-autofocus maxLength={80} value={nombre} onChange={e => escribir(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              if (nombre.trim() && !guardar.isPending) guardar.mutate(accion)
            }} /></Campo>}
      {guardar.isError && <p role="alert" className="text-sm text-danger">{mensaje}</p>}
    </Dialogo>}
  </div>
}
