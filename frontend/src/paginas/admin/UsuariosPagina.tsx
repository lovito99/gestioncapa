import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, mensajeDeError } from '@/lib/api'
import { capacidades } from '@/lib/capacidades'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'

const nombresRol = { admin: 'Administrador', instructor: 'Instructor', agremiado: 'Agremiado' }
const estadosPadron = {
  HABILITADO: 'Habilitado',
  INHABILITADO: 'Inhabilitado',
  NO_ENCONTRADO: 'No figura en el padrón',
  SIN_VINCULO: 'Vínculo sin verificar',
  SIN_DNI: 'Sin DNI',
  NO_DISPONIBLE: 'Padrón no disponible',
}
type Persona = {
  id: string
  nombre: string
  email: string
  dniParcial: string | null
  rol: keyof typeof nombresRol
  activo: boolean
  habilitacion: keyof typeof estadosPadron
}
const tamanoPagina = 20

export function UsuariosPagina() {
  const cache = useQueryClient()
  const [pagina, cambiarPagina] = useState(1)
  const [buscar, cambiarBuscar] = useState('')
  const [rol, cambiarRol] = useState('')
  const [editar, cambiarEditar] = useState<Persona | null>(null)
  const [formulario, cambiarFormulario] = useState(false)
  const [guardando, cambiarGuardando] = useState(false)
  const [error, cambiarError] = useState('')
  const [estadoDe, cambiarEstadoDe] = useState<Persona | null>(null)
  const estado = useMutation({
    mutationFn: ({ persona, motivo }: { persona: Persona; motivo: string }) =>
      api.put(`/usuarios/${persona.id}`, { nombre: persona.nombre, rol: persona.rol, activo: !persona.activo, motivo }),
    onSuccess: async () => { cambiarEstadoDe(null); await cache.invalidateQueries({ queryKey: ['usuarios'] }); await cache.invalidateQueries({ queryKey: ['colegiados'] }) },
  })
  const parametros = { pagina, buscar: buscar.trim(), tamanoPagina, rol: rol || undefined }
  const consulta = useQuery({
    queryKey: ['usuarios', parametros],
    queryFn: async ({ signal }) => (await api.get<{ items: Persona[]; total: number }>('/usuarios', { params: parametros, signal })).data,
    gcTime: 0,
  })
  const totalPaginas = consulta.data ? Math.max(1, Math.ceil(consulta.data.total / tamanoPagina)) : undefined
  // Una edición puede retirar la última coincidencia de la página actual.
  if (totalPaginas !== undefined && pagina > totalPaginas) cambiarPagina(totalPaginas)

  function irAPagina(destino: number) {
    cambiarPagina(destino)
    window.scrollTo(0, 0)
  }

  function limpiarBusqueda() {
    cambiarPagina(1)
    cambiarBuscar('')
    cambiarRol('')
  }
  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault(); cambiarError(''); cambiarGuardando(true)
    const datos = new FormData(evento.currentTarget)
    const dni = String(datos.get('dni')).trim()
    const email = String(datos.get('email')).trim().toLowerCase()
    const nombre = editar ? String(datos.get('nombre')) : `${String(datos.get('nombres')).trim()} ${String(datos.get('apellidos')).trim()}`
    const cuerpo = { nombre, rol: String(datos.get('rol')), activo: datos.get('activo')==='si', motivo: String(datos.get('motivo')),
      ...(!editar || email !== editar.email.toLowerCase() ? { email } : {}), ...(dni ? { dni } : {}) }
    try {
      if (editar) await api.put(`/usuarios/${editar.id}`,cuerpo)
      else await api.post('/usuarios',{ ...cuerpo,password:String(datos.get('password')) })
      await cache.invalidateQueries({ queryKey:['usuarios'] }); await cache.invalidateQueries({ queryKey:['colegiados'] })
      cambiarFormulario(false); cambiarEditar(null)
    } catch (fallo) { cambiarError(mensajeDeError(fallo,'No pudimos guardar el usuario. Revisa los datos e intenta de nuevo.')) }
    finally { cambiarGuardando(false) }
  }
  const cerrar = () => { cambiarFormulario(false); cambiarEditar(null) }

  if (formulario) return <div className="mx-auto w-full max-w-200 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    <button type="button" onClick={cerrar} disabled={guardando} className="rounded text-sm font-semibold text-brand hover:underline">← Volver a usuarios</button>
    <h1 className="font-serif text-2xl font-bold text-ink">{editar ? 'Editar usuario' : 'Nuevo usuario'}</h1>
    <form key={editar?.id ?? 'nuevo'} onSubmit={e => void guardar(e)} className="space-y-6">
      <section aria-labelledby="datos-cuenta" className="space-y-4 rounded-xl border border-line bg-white p-5 sm:p-6">
        <h2 id="datos-cuenta" className="font-serif text-xl font-bold text-ink">Datos de la cuenta</h2>
        {editar ? <Campo etiqueta="Nombres y apellidos"><Entrada name="nombre" defaultValue={editar.nombre} required maxLength={120} /></Campo>
          : <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombres"><Entrada name="nombres" required maxLength={60} /></Campo>
            <Campo etiqueta="Apellidos"><Entrada name="apellidos" required maxLength={59} /></Campo>
          </div>}
        <Campo etiqueta="DNI" ayuda={editar?.dniParcial ? `DNI actual ${editar.dniParcial}. Deja el campo vacío para conservarlo.` : 'Ingresa los 8 dígitos.'}>
          <Entrada name="dni" autoComplete="off" inputMode="numeric" pattern="[0-9]{8}" maxLength={8} />
        </Campo>
        <Campo etiqueta="Correo electrónico"><Entrada name="email" type="email" defaultValue={editar?.email} required maxLength={180} /></Campo>
        {!editar && <Campo etiqueta={capacidades.contrasenaTemporal ? 'Contraseña temporal' : 'Contraseña inicial'}
          ayuda={capacidades.contrasenaTemporal ? 'Deberá cambiarla en su primer ingreso.' : 'Mínimo 8 caracteres.'}>
          <Entrada name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Campo>}
        <Campo etiqueta="Rol"><Selector name="rol" defaultValue={editar?.rol ?? 'agremiado'}>{Object.entries(nombresRol).map(([valor,nombre]) => <option key={valor} value={valor}>{nombre}</option>)}</Selector></Campo>
        <Campo etiqueta="Estado"><Selector name="activo" defaultValue={editar && !editar.activo ? 'no' : 'si'}><option value="si">Activo</option><option value="no">Desactivado</option></Selector></Campo>
        <Campo etiqueta="Motivo del cambio" ayuda="Queda registrado en la auditoría."><Entrada name="motivo" required maxLength={1000} /></Campo>
        <p className="text-xs text-muted">El nombre y el DNI vienen de la base de afiliados: solo el administrador los cambia.</p>
      </section>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" className="bg-transparent text-brand ring-0 hover:bg-brand-soft" disabled={guardando} onClick={cerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={guardando}>{editar ? 'Guardar cambios' : 'Crear usuario'}</Boton>
      </div>
    </form>
  </div>

  const abrir = (persona: Persona | null) => { cambiarEditar(persona); cambiarError(''); cambiarFormulario(true) }
  const accion = 'min-h-10 rounded text-sm font-semibold text-brand hover:underline'
  const columnas = 'lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_7rem_7rem_9rem_9rem]'

  return <div className="mx-auto w-full max-w-300 space-y-5 px-4 py-6 wrap-anywhere sm:px-8 sm:py-10">
    <div>
      <h1 className="font-serif text-2xl font-bold text-ink">Usuarios</h1>
      <p className="mt-1 text-sm text-muted">Crea cuentas, asigna roles y desactiva accesos.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-[1fr_13rem]">
      <Campo etiqueta="Buscar" ayuda="Para buscar por DNI, ingresa los 8 dígitos.">
        <Entrada type="search" placeholder="Nombre, DNI o correo" autoComplete="off" maxLength={180}
          value={buscar} onChange={e => { cambiarBuscar(e.target.value); cambiarPagina(1) }} />
      </Campo>
      <Campo etiqueta="Filtrar por rol">
        <Selector value={rol} onChange={e => { cambiarRol(e.target.value); cambiarPagina(1) }}>
          <option value="">Todos los roles</option>
          {Object.entries(nombresRol).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
        </Selector>
      </Campo>
    </div>
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje="No pudimos cargar los usuarios." onReintentar={consulta.refetch} /> : <>
      {!consulta.data.total ? (
        <div className="space-y-3 rounded-xl border border-line bg-white p-5 text-sm">
          <p role="status" className="text-muted">
            <strong className="block text-ink">No encontramos usuarios que coincidan.</strong>
            Revisa el nombre, el DNI de 8 dígitos o el correo. También puedes quitar el filtro de rol.
          </p>
          <Boton variante="secundario" onClick={limpiarBusqueda}>Limpiar búsqueda</Boton>
        </div>
      ) :
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div aria-hidden className={`hidden gap-3 border-b border-line px-4 py-3 text-xs font-medium text-muted uppercase lg:grid ${columnas}`}>
            <span>Nombre y DNI</span><span>Correo</span><span>Rol</span><span>Estado</span><span>Habilitación</span><span>Acciones</span>
          </div>
          <ul className="divide-y divide-line">{consulta.data.items.map(p => <li key={p.id} className={`grid gap-x-3 gap-y-1 px-4 py-3 text-sm lg:items-center ${columnas}`}>
            <span className="font-semibold text-ink">
              {p.nombre}
              <span className="block text-xs font-normal text-muted">DNI {p.dniParcial ?? 'no registrado'}</span>
            </span>
            <span className="text-muted">{p.email}</span>
            <span className="text-muted">{nombresRol[p.rol]}</span>
            <span><Etiqueta tono={p.activo ? 'exito' : 'neutro'}>{p.activo ? 'Activo' : 'Desactivado'}</Etiqueta></span>
            <span className={p.habilitacion === 'INHABILITADO' ? 'text-danger-strong' : 'text-muted'}>
              <span className="lg:sr-only">Habilitación · </span>{estadosPadron[p.habilitacion]}
            </span>
            <span className="flex gap-4">
              <button type="button" className={accion} aria-label={`Editar ${p.nombre}`} onClick={() => abrir(p)}>Editar</button>
              <button type="button" className={accion} aria-label={`${p.activo ? 'Desactivar' : 'Activar'} ${p.nombre}`}
                onClick={() => { estado.reset(); cambiarEstadoDe(p) }}>{p.activo ? 'Desactivar' : 'Activar'}</button>
            </span>
          </li>)}</ul>
        </div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {consulta.data.total > 0 && <div className="flex flex-wrap items-center gap-3 text-sm">
          <Boton variante="secundario" disabled={pagina === 1} onClick={() => irAPagina(pagina - 1)}>Anterior</Boton>
          <span>Página {pagina} de {totalPaginas}</span>
          <Boton variante="secundario" disabled={pagina * tamanoPagina >= consulta.data.total} onClick={() => irAPagina(pagina + 1)}>Siguiente</Boton>
        </div>}
        <Boton onClick={() => abrir(null)}>Nuevo usuario</Boton>
      </div>
    </>}
    <Dialogo abierto={!!estadoDe} onCerrar={() => cambiarEstadoDe(null)} titulo={estadoDe?.activo ? '¿Desactivar usuario?' : '¿Activar usuario?'}
      acciones={<>
        <Boton variante="secundario" onClick={() => cambiarEstadoDe(null)}>Cancelar</Boton>
        <Boton type="submit" form="cambiar-estado" variante={estadoDe?.activo ? 'peligro' : 'primario'} cargando={estado.isPending}>{estadoDe?.activo ? 'Desactivar' : 'Activar'}</Boton>
      </>}>
      <form id="cambiar-estado" className="space-y-3" onSubmit={evento => {
        evento.preventDefault()
        if (estadoDe) estado.mutate({ persona: estadoDe, motivo: String(new FormData(evento.currentTarget).get('motivo')).trim() })
      }}>
        <p>{estadoDe?.activo ? `${estadoDe.nombre} no podrá iniciar sesión. Sus cursos y certificados se conservan.` : `${estadoDe?.nombre} podrá volver a iniciar sesión.`}</p>
        <Campo etiqueta="Motivo" ayuda="Queda registrado en la auditoría."><Entrada name="motivo" required maxLength={1000} data-autofocus /></Campo>
        {estado.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(estado.error, 'No pudimos cambiar el estado.')}</p>}
      </form>
    </Dialogo>
  </div>
}
