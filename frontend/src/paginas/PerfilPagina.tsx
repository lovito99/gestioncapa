import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { useEnlaceCuenta } from '@/auth/useEnlaceCuenta'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { cuenta } from '@/servicios/cuenta'

export function PerfilPagina() {
  const { usuario } = useAuth()
  const cache = useQueryClient()
  const key = ['perfil', usuario?.id]
  const consulta = useQuery({ queryKey: key, queryFn: ({ signal }) => cuenta.perfil(signal), gcTime: 0, retry: false })
  const [ocupado, setOcupado] = useState<'telefono' | 'correo' | null>(null)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')

  async function guardar(evento: FormEvent<HTMLFormElement>, campo: 'telefono' | 'correo') {
    evento.preventDefault()
    const formulario = evento.currentTarget
    const datos = new FormData(formulario)
    setOcupado(campo)
    setAviso('')
    setError('')
    try {
      if (campo === 'telefono') {
        const actualizado = await cuenta.editarTelefono(String(datos.get('celular')))
        cache.setQueryData(key, actualizado)
        setAviso('Tu número de celular se actualizó.')
      } else {
        const password = datos.get('password')
        await cuenta.solicitarCorreo(String(datos.get('email')), typeof password === 'string' ? password : undefined)
        formulario.reset()
        setAviso('Te enviamos un enlace al nuevo correo. Tu dirección actual sigue vigente hasta que lo confirmes.')
      }
    } catch (fallo) {
      setError(mensajeDeError(fallo, 'No pudimos guardar el cambio. Intenta de nuevo.'))
    } finally {
      setOcupado(null)
    }
  }

  if (consulta.isPending) return <Cargando texto="Consultando tu perfil…" />
  if (consulta.isError) return <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos consultar tu perfil.')} onReintentar={consulta.refetch} />
  const perfil = consulta.data

  return <div className="mx-auto w-full max-w-210 space-y-5 px-4 py-8 sm:px-8">
    <h1 className="text-2xl font-semibold text-ink">Mi perfil</h1>
    <section className="rounded-xl border border-line bg-white p-5">
      <h2 className="font-semibold">Datos de afiliación</h2>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <div><dt className="text-sm text-muted">Nombre</dt><dd className="wrap-anywhere">{perfil.nombre}</dd></div>
        <div><dt className="text-sm text-muted">DNI</dt><dd>{perfil.dni ?? 'Sin registrar'}</dd></div>
      </dl>
      <p className="mt-3 text-sm text-muted">Si necesitas corregir estos datos, contacta a un administrador del CPPP.</p>
    </section>
    {aviso && <p role="status" className="text-sm text-success">{aviso}</p>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <div className="grid items-start gap-4 md:grid-cols-2">
      <form className="space-y-4 rounded-xl border border-line bg-white p-5" onSubmit={evento => void guardar(evento, 'telefono')}>
        <h2 className="font-semibold">Celular</h2>
        <Campo etiqueta="Número de celular" ayuda="9 dígitos. Empieza con 9.">
          <Entrada name="celular" autoComplete="tel-national" inputMode="numeric" defaultValue={perfil.celular ?? ''} pattern="9[0-9]{8}" maxLength={9} required />
        </Campo>
        <Boton type="submit" cargando={ocupado === 'telefono'} disabled={ocupado !== null}>Guardar celular</Boton>
      </form>
      <form className="space-y-4 rounded-xl border border-line bg-white p-5" onSubmit={evento => void guardar(evento, 'correo')}>
        <h2 className="font-semibold">Correo electrónico</h2>
        <p className="wrap-anywhere text-sm text-muted">Correo actual: {perfil.email}</p>
        <Campo etiqueta="Nuevo correo electrónico">
          <Entrada name="email" type="email" maxLength={180} required />
        </Campo>
        {perfil.tieneContrasena && <Campo etiqueta="Contraseña actual">
          <Entrada name="password" type="password" autoComplete="current-password" required />
        </Campo>}
        <Boton type="submit" cargando={ocupado === 'correo'} disabled={ocupado !== null}>Enviar confirmación</Boton>
      </form>
    </div>
  </div>
}

export function ConfirmarCorreoPagina() {
  const { usuario, cerrar } = useAuth()
  const [token, quitarToken] = useEnlaceCuenta()
  const [confirmado, setConfirmado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function confirmar() {
    if (!token) return
    setOcupado(true)
    setError('')
    try {
      const { usuarioId } = await cuenta.confirmarCorreo(token)
      quitarToken()
      setConfirmado(true)
      if (usuarioId === usuario?.id) await cerrar()
    } catch (fallo) {
      setError(mensajeDeError(fallo, 'No pudimos confirmar el correo.'))
    } finally {
      setOcupado(false)
    }
  }

  return <PaginaPublica><main className="mx-auto w-full max-w-140 space-y-4 px-4 py-8">
    <h1 className="text-2xl font-semibold">Confirmar nuevo correo</h1>
    {confirmado ? <>
      <p role="status">Tu correo se actualizó. Inicia sesión con la nueva dirección.</p>
      <Link to="/login" className="font-semibold text-brand underline">Iniciar sesión</Link>
    </> : token ? <>
      <p>Confirma el cambio de correo de tu cuenta de GestionCapa.</p>
      <Boton cargando={ocupado} onClick={() => void confirmar()}>Confirmar correo</Boton>
    </> : <p>Abre el enlace de confirmación de tu correo para continuar.</p>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
  </main></PaginaPublica>
}
