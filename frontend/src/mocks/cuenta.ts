import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { esquemaAcademico, sinNumeroSobrante } from '@/lib/academico'
import { academicoPorUsuario } from './academico'
import { usuarios } from './datos'
import { rechazoLegalDemo } from './legal'

const api = import.meta.env.VITE_API_URL ?? '/api'
const sinSesion = () => HttpResponse.json({ code: 'NO_AUTENTICADO', message: 'Vuelve a iniciar sesión.' }, { status: 401 })
const sinCorreo = () => HttpResponse.json({
  code: 'CORREO_NO_DISPONIBLE',
  message: 'El envío de enlaces está disponible al usar el servidor real.'
}, { status: 503 })
const usuarioDe = (request: Request) => usuarios.find(usuario =>
  usuario.activo !== false && request.headers.get('Authorization') === `Bearer demo-${usuario.id}`)
const datosDe = (usuario: typeof usuarios[number]) => ({
  nombre: usuario.nombre, dni: usuario.dni ?? null, email: usuario.email, celular: usuario.celular ?? null, tieneContrasena: true,
  ...academicoPorUsuario.get(usuario.id),
})
const temporal = z.strictObject({ password: z.string().min(8).max(72) })
const telefono = z.strictObject({ celular: z.string().regex(/^9\d{8}$/) })

export const handlersCuenta = [
  http.post(`${api}/auth/contrasena-temporal`, async ({ request }) => {
    const usuario = usuarioDe(request)
    if (!usuario) return sinSesion()
    const legal = rechazoLegalDemo(usuario)
    if (legal) return legal
    if (!usuario.debeCambiarContrasena) return HttpResponse.json({ code: 'SIN_CONTRASENA_TEMPORAL', message: 'Tu contraseña ya no es temporal.' }, { status: 409 })
    const entrada = temporal.safeParse(await request.json())
    if (!entrada.success || entrada.data.password === usuario.password)
      return HttpResponse.json({ code: 'VALIDACION', message: 'Usa una contraseña nueva de 8 a 72 caracteres.' }, { status: 422 })
    usuario.password = entrada.data.password
    delete usuario.debeCambiarContrasena
    return new HttpResponse(null, { status: 204 })
  }),
  http.post(`${api}/auth/recuperar`, sinCorreo),
  http.post(`${api}/auth/recuperar/confirmar`, sinCorreo),
  http.get(`${api}/perfil`, ({ request }) => {
    const usuario = usuarioDe(request)
    if (!usuario) return sinSesion()
    return rechazoLegalDemo(usuario) ?? HttpResponse.json(datosDe(usuario))
  }),
  http.patch(`${api}/perfil`, async ({ request }) => {
    const usuario = usuarioDe(request)
    if (!usuario) return sinSesion()
    const legal = rechazoLegalDemo(usuario)
    if (legal) return legal
    const entrada = telefono.safeParse(await request.json())
    if (!entrada.success) return HttpResponse.json({ code: 'VALIDACION', message: 'Revisa tu número de celular.' }, { status: 422 })
    usuario.celular = entrada.data.celular
    return HttpResponse.json(datosDe(usuario))
  }),
  http.post(`${api}/perfil/correo`, ({ request }) => {
    const usuario = usuarioDe(request)
    if (!usuario) return sinSesion()
    return rechazoLegalDemo(usuario) ?? sinCorreo()
  }),
  http.patch(`${api}/perfil/academico`, async ({ request }) => {
    const usuario = usuarioDe(request)
    if (!usuario) return sinSesion()
    if (usuario.rol !== 'AGREMIADO') return HttpResponse.json({ code: 'SIN_PERMISO', message: 'Los datos académicos son del agremiado.' }, { status: 403 })
    const legal = rechazoLegalDemo(usuario)
    if (legal) return legal
    const entrada = esquemaAcademico.safeParse(await request.json())
    if (!entrada.success) {
      const fields = Object.fromEntries(entrada.error.issues.map(problema => [String(problema.path[0]), problema.message]))
      return HttpResponse.json({ code: 'VALIDACION', message: 'Revisa tus datos académicos.', fields }, { status: 422 })
    }
    academicoPorUsuario.set(usuario.id, sinNumeroSobrante(entrada.data))
    return HttpResponse.json(datosDe(usuario))
  }),
  http.post(`${api}/perfil/correo/confirmar`, sinCorreo),
]
