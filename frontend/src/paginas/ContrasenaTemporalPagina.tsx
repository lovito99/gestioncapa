import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate } from 'react-router-dom'
import { inicioPorRol } from '@/auth/inicioPorRol'
import { useAuth } from '@/auth/useAuth'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { mensajeDeError } from '@/lib/api'
import { cuenta } from '@/servicios/cuenta'

/** Figma 1.3: quien entra con una contraseña temporal crea la suya antes de continuar. */
export function ContrasenaTemporalPagina() {
  const { usuario, cerrar } = useAuth()
  const cache = useQueryClient()
  const [errorLocal, cambiarErrorLocal] = useState('')
  const guardar = useMutation({ mutationFn: cuenta.cambiarTemporal, onSuccess: () => cache.invalidateQueries({ queryKey: ['auth', 'me'] }) })

  if (!usuario) return <Navigate to="/login" replace />
  if (!usuario.debeCambiarContrasena) return <Navigate to={inicioPorRol(usuario)} replace />

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const password = String(datos.get('password'))
    if (password !== datos.get('confirmacion')) return cambiarErrorLocal('Las contraseñas deben coincidir.')
    cambiarErrorLocal('')
    guardar.mutate(password)
  }

  return <PaginaPublica encabezado="acceso">
    <main className="mx-auto w-full max-w-120 space-y-5 px-4 py-8 sm:py-12">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Crea tu contraseña</h1>
        <p className="mt-1 text-sm text-muted">Por seguridad, cambia la contraseña temporal antes de continuar.</p>
      </div>
      <form onSubmit={enviar} className="space-y-4 rounded-xl border border-line bg-white p-5">
        <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 8 caracteres.">
          <Entrada name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
        </Campo>
        <Campo etiqueta="Repite la contraseña">
          <Entrada name="confirmacion" type="password" autoComplete="new-password" required />
        </Campo>
        {(errorLocal || guardar.isError) && <Alerta tipo="error">{errorLocal || mensajeDeError(guardar.error, 'No pudimos guardar tu contraseña.')}</Alerta>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Boton variante="secundario" onClick={() => void cerrar()}>Cerrar sesión</Boton>
          <Boton type="submit" cargando={guardar.isPending}>Guardar y continuar</Boton>
        </div>
      </form>
    </main>
  </PaginaPublica>
}
