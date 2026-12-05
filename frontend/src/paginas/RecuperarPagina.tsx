import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { useEnlaceCuenta } from '@/auth/useEnlaceCuenta'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada } from '@/components/ui/Entrada'
import { mensajeDeError } from '@/lib/api'
import { CPPP } from '@/lib/cppp'
import { cuenta } from '@/servicios/cuenta'

export function RecuperarPagina() {
  const { usuario, cerrar } = useAuth()
  const [token, quitarToken] = useEnlaceCuenta()
  const [estado, setEstado] = useState<'solicitado' | 'confirmado' | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const mensaje = encodeURIComponent('Necesito ayuda para recuperar el acceso a mi cuenta de capacitaciones del CPPP.')

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const password = String(datos.get('password') ?? '')
    if (token !== null && password !== datos.get('confirmacion')) {
      setError('Las contraseñas deben coincidir.')
      return
    }
    setOcupado(true)
    setError('')
    try {
      if (token !== null) {
        const { usuarioId } = await cuenta.restablecer(token, password)
        quitarToken()
        setEstado('confirmado')
        if (usuarioId === usuario?.id) await cerrar()
      } else {
        await cuenta.recuperar(String(datos.get('email')))
        setEstado('solicitado')
      }
    } catch (fallo) {
      setError(mensajeDeError(fallo, 'No pudimos completar la solicitud. Intenta de nuevo.'))
    } finally {
      setOcupado(false)
    }
  }

  return <PaginaPublica><main className="mx-auto w-full max-w-140 space-y-5 px-4 py-8 wrap-anywhere">
    <EnlaceVolver to="/login">Volver a iniciar sesión</EnlaceVolver>
    <h1 className="text-2xl font-bold">{token === null ? 'Recuperar mi contraseña' : 'Establecer nueva contraseña'}</h1>
    {token === null && estado === 'confirmado' ? <div className="space-y-3">
      <p role="status">Tu contraseña se actualizó. Ya puedes iniciar sesión con la nueva.</p>
      <Link to="/login" className="font-semibold text-brand underline">Iniciar sesión</Link>
    </div> : token === null && estado === 'solicitado' ? <div className="space-y-3">
      <p role="status">Si tu cuenta puede recuperarse por correo, recibirás un enlace. Revisa también tu carpeta de correo no deseado.</p>
      <Boton variante="secundario" onClick={() => setEstado(null)}>Solicitar otro enlace</Boton>
    </div> : <form className="space-y-4 rounded-xl border border-line bg-white p-4" onSubmit={evento => void enviar(evento)}>
      {token !== null ? <>
        <Campo etiqueta="Nueva contraseña" ayuda="Usa al menos 8 caracteres.">
          <Entrada name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
        </Campo>
        <Campo etiqueta="Repite la contraseña">
          <Entrada name="confirmacion" type="password" autoComplete="new-password" required />
        </Campo>
      </> : <Campo etiqueta="Correo electrónico" ayuda="Ingresa el correo registrado en tu cuenta.">
        <Entrada name="email" type="email" autoComplete="email" maxLength={180} required />
      </Campo>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" cargando={ocupado}>{token === null ? 'Enviar enlace' : 'Guardar contraseña'}</Boton>
        {token !== null && <Boton variante="secundario" disabled={ocupado} onClick={() => { quitarToken(); setEstado(null); setError('') }}>Solicitar otro enlace</Boton>}
      </div>
    </form>}
    {estado !== 'confirmado' && <p className="text-sm text-muted">
      Si necesitas ayuda, <a className="font-semibold text-brand underline" href={`https://wa.me/51${CPPP.whatsapp}?text=${mensaje}`} target="_blank" rel="noreferrer">contacta al CPPP</a>.
    </p>}
  </main></PaginaPublica>
}
