import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, sesionDe } from './comun'

/**
 * La demo no tiene servidor de video: genera enlaces y muestra la sala de espera,
 * pero la credencial llega sin dirección del servidor.
 */
const invitacion = { titulo: 'Evaluación formativa en el aula', sesion: 'Sesión 2', inicioProgramado: '2026-12-14T23:00:00Z' }
/** `demo` siempre existe para poder ver la pantalla del invitado. */
const codigos = new Set(['demo'])
const esperaPorReunion = new Map<string, 'INVITADOS' | 'TODOS'>()

const noExiste = () => fallo(404, 'INVITACION_NO_VALIDA', 'El enlace no es válido o ya venció. Pide uno nuevo al instructor.')

export const handlersInvitados = [
  http.post(`${API}/reuniones/:id/invitaciones`, ({ request }) => {
    const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR']); if (auth.error) return auth.error
    const codigo = crypto.randomUUID().slice(0, 8)
    codigos.add(codigo)
    return HttpResponse.json({ codigo }, { status: 201 })
  }),
  http.put(`${API}/reuniones/:id/sala-espera`, async ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR']); if (auth.error) return auth.error
    const entrada = z.object({ modo: z.enum(['INVITADOS', 'TODOS']) }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Elige quién espera antes de entrar.')
    esperaPorReunion.set(String(params.id), entrada.data.modo)
    return HttpResponse.json(entrada.data)
  }),
  http.get(`${API}/publico/invitaciones/:codigo`, ({ params }) =>
    codigos.has(String(params.codigo)) ? HttpResponse.json(invitacion) : noExiste()),
  http.post(`${API}/publico/invitaciones/:codigo/credencial`, async ({ request, params }) => {
    if (!codigos.has(String(params.codigo))) return noExiste()
    const entrada = z.object({ nombre: z.string().trim().min(3).max(120), aceptaGrabacion: z.boolean().optional() }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Escribe tu nombre y apellidos.')
    if (params.codigo !== 'demo' && !codigos.delete(String(params.codigo))) return noExiste()
    return HttpResponse.json({
      identificador: `invitado-${crypto.randomUUID()}`, nombre: entrada.data.nombre, token: '', dominio: '', direccionServidor: '', nombreSala: '',
      politicas: { camaraPermitida: true, microfonoPermitido: false, pantallaPermitida: false, manoPermitida: true, porcentajeMinimo: 70, grabacionPrevista: false },
    })
  }),
]
