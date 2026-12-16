import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { useEnlaceCuenta } from '@/auth/useEnlaceCuenta'
import { PaginaPublica } from '@/components/layout/Pagina'
import { FondoCppp } from '@/components/layout/FondoCppp'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada } from '@/components/ui/Entrada'
import { esApiError, mensajeDeError } from '@/lib/api'
import { CPPP } from '@/lib/cppp'
import { cuenta } from '@/servicios/cuenta'

export function RecuperarPagina() {
  const { usuario, cerrar } = useAuth()
  const [token, quitarToken] = useEnlaceCuenta()
  const [estado, setEstado] = useState<'solicitado' | 'confirmado' | 'vencido' | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [noCoinciden, setNoCoinciden] = useState(false)
  const mensaje = encodeURIComponent('Necesito ayuda para recuperar el acceso a mi cuenta de capacitaciones del CPPP.')

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const password = String(datos.get('password') ?? '')
    setError('')
    if (token !== null && password !== datos.get('confirmacion')) {
      setNoCoinciden(true)
      return
    }
    setNoCoinciden(false)
    setOcupado(true)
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
      if (token !== null && esApiError(fallo, 'ENLACE_INVALIDO')) setEstado('vencido')
      else setError(mensajeDeError(fallo, 'No pudimos completar la solicitud. Intenta de nuevo.'))
    } finally {
      setOcupado(false)
    }
  }

  const enviado = token === null && estado === 'solicitado'
  const cambiada = token === null && estado === 'confirmado'
  const vencido = estado === 'vencido'
  const titulo = enviado ? 'Revisa tu correo' : cambiada ? 'Contraseña actualizada'
    : token !== null || vencido ? 'Nueva contraseña' : enviado ? 'Revisa tu correo' : '¿Olvidaste tu contraseña?'
  const tarjeta = 'space-y-4 rounded-xl border border-line bg-white p-5'
  const pie = 'flex flex-col gap-3 sm:flex-row sm:justify-end'
  const volver = <Link to="/login" className="inline-flex h-10 items-center justify-center rounded-lg px-5 text-sm font-semibold text-brand ring-1 ring-brand ring-inset hover:bg-brand-soft">Volver a iniciar sesión</Link>

  return <PaginaPublica><div className="relative isolate flex-1"><FondoCppp /><main className="mx-auto w-full max-w-120 space-y-5 px-4 py-8 wrap-anywhere sm:py-12">
    {!enviado && !cambiada && <EnlaceVolver to="/login">Volver a iniciar sesión</EnlaceVolver>}
    <div>
      <h1 className="font-serif text-2xl font-bold text-ink">{titulo}</h1>
      {token === null && estado === null && <p className="mt-1 text-sm text-muted">Escribe tu correo y te enviaremos un enlace.</p>}
    </div>
    {vencido ? <div className={tarjeta}>
      <Aviso tipo="error" titulo="El enlace ya no es válido">Venció o ya se usó. Solicita uno nuevo.</Aviso>
      <div className={pie}><Boton onClick={() => { quitarToken(); setEstado(null) }}>Solicitar otro enlace</Boton></div>
    </div> : cambiada ? <div className={tarjeta}>
      <Aviso tipo="exito" titulo="Tu contraseña se actualizó">Ya puedes iniciar sesión con la nueva.</Aviso>
      <div className={pie}>{volver}</div>
    </div> : enviado ? <div className={tarjeta}>
      <Aviso tipo="exito" titulo="Solicitud recibida">Si el correo está registrado, recibirás un enlace para crear una nueva contraseña. Revisa también tu carpeta de correo no deseado.</Aviso>
      <div className={pie}>
        <Boton variante="secundario" className="bg-transparent text-brand ring-0 hover:bg-brand-soft" onClick={() => setEstado(null)}>Solicitar otro enlace</Boton>
        {volver}
      </div>
    </div> : <form className={tarjeta} onSubmit={evento => void enviar(evento)}>
      {token !== null ? <>
        <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 8 caracteres. La anterior dejará de funcionar.">
          <Entrada name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
        </Campo>
        <Campo etiqueta="Repite la contraseña" error={noCoinciden ? 'Las contraseñas no coinciden.' : undefined}>
          <Entrada name="confirmacion" type="password" autoComplete="new-password" required estado={noCoinciden ? 'error' : 'normal'} />
        </Campo>
      </> : <Campo etiqueta="Correo electrónico">
        <Entrada name="email" type="email" autoComplete="email" placeholder="nombre@correo.com" maxLength={180} required />
      </Campo>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className={pie}>
        {token !== null && <Boton variante="secundario" className="bg-transparent text-brand ring-0 hover:bg-brand-soft" disabled={ocupado}
          onClick={() => { quitarToken(); setEstado(null); setError(''); setNoCoinciden(false) }}>Solicitar otro enlace</Boton>}
        <Boton type="submit" cargando={ocupado}>{token === null ? 'Enviar enlace' : 'Guardar contraseña'}</Boton>
      </div>
    </form>}
    {!cambiada && <p className="text-sm text-muted">
      <a className="font-semibold text-brand underline" href={`https://wa.me/51${CPPP.whatsapp}?text=${mensaje}`} target="_blank" rel="noreferrer">Solicitar ayuda al CPPP</a>
    </p>}
  </main></div></PaginaPublica>
}
