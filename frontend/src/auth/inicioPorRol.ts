import type { Rol, Usuario } from '@/types/api'

/** Los roles vigentes comparten una ruta protegida que muestra su propio panel. */
const INICIO: Record<Rol, string> = {
  ADMIN: '/inicio',
  INSTRUCTOR: '/inicio',
  AGREMIADO: '/inicio',
}

/** Un rol desconocido va a una página sin redirecciones, nunca de vuelta al login */
export const inicioPorRol = (usuario: Usuario) => INICIO[usuario.rol] ?? '/sin-permiso'
