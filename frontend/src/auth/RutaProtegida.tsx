import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { sesion } from '@/lib/sesion'
import { loginDelCursoActual } from '@/lib/retornoCurso'
import type { Rol } from '@/types/api'
import { useAuth } from './useAuth'
import { inicioPorRol } from './inicioPorRol'
import { Cargando } from '@/components/ui/Estados'

/** Deja pasar solo a usuarios con sesión vigente y con el rol indicado. */
export function RutaProtegida({ rol }: { rol?: Rol }) {
  const { usuario, expirar, consentimiento, verificandoSesion, errorSesion, actualizarSesion } = useAuth()
  const ubicacion = useLocation()
  // Se revisa en cada navegación: el token puede vencer con la pestaña abierta.
  const expirada = usuario !== null && sesion.expirada()
  const usuarioId = usuario?.id
  useEffect(() => {
    if (usuarioId) void actualizarSesion()
  }, [ubicacion.pathname, usuarioId, actualizarSesion])

  useEffect(() => {
    if (expirada) expirar()
  }, [expirada, expirar])

  // Tras expirar, `usuario` pasa a null y se redirige conservando el destino.
  if (expirada) return null

  // Se guarda también la query para no perder, p. ej., el token del QR escaneado
<<<<<<< HEAD
  const desde = ubicacion.pathname + ubicacion.search + ubicacion.hash
  if (!usuario) return <Navigate to={loginDelCursoActual(ubicacion.pathname)} replace state={{ desde }} />
=======
  if (!usuario) return <Navigate to={loginDelCursoActual(ubicacion.pathname)} replace state={{ desde: ubicacion.pathname + ubicacion.search }} />
  if (usuario.consentimientoPendiente) return <Navigate to={rutaConsentimiento(ubicacion.pathname + ubicacion.search + ubicacion.hash)} replace />
  if (usuario.debeCambiarContrasena) return <Navigate to="/contrasena-temporal" replace />
>>>>>>> main
  if (rol && usuario.rol !== rol) return <Navigate to={inicioPorRol(usuario)} replace />
  // Revalidar al recuperar el foco no debe desmontar formularios ya autorizados.
  const pendiente = errorSesion || !consentimiento || consentimiento.requiereAceptacion
  if (verificandoSesion && pendiente) return <Cargando texto="Verificando sesión…" />
  if (pendiente && ['AGREMIADO', 'INSTRUCTOR'].includes(usuario.rol)) {
    return <Navigate to="/aceptar-condiciones" replace state={{ desde }} />
  }
  return <Outlet />
}
