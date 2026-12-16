import { http, HttpResponse } from 'msw'
import { API, fallo, sesionDe } from './comun'
import type { AvisoPlataforma } from '@/servicios/avisos'

const porUsuario = new Map<string, AvisoPlataforma[]>()
const hace = (horas: number) => new Date(Date.now() - horas * 3600000).toISOString()
const semilla = (usuarioId: string): AvisoPlataforma[] => usuarioId !== 'p-1' ? [] : [
  { id: 'av-1', tipo: 'SESION', titulo: 'Cambió una sesión', detalle: 'Revisa la nueva fecha en tus cursos.', ruta: '/participante/cursos', creadoEn: hace(1), leido: false },
  { id: 'av-2', tipo: 'CERTIFICADO', titulo: 'Tu constancia está lista', detalle: 'Ya puedes descargarla.', ruta: '/participante/certificados', creadoEn: hace(26), leido: false },
  { id: 'av-3', tipo: 'INSCRIPCION', titulo: 'Inscripción confirmada', detalle: 'Quedaste inscrito en el curso.', ruta: '/participante/cursos', creadoEn: hace(72), leido: true },
]
const bandeja = (id: string) => porUsuario.get(id) ?? porUsuario.set(id, semilla(id)).get(id)!

export const handlersAvisos = [
  http.get(`${API}/avisos`, ({ request }) => {
    const auth = sesionDe(request); if (auth.error) return auth.error
    const items = bandeja(auth.usuario.id)
    return HttpResponse.json({ items, sinLeer: items.filter(a => !a.leido).length })
  }),
  http.post(`${API}/avisos/:id/leer`, ({ request, params }) => {
    const auth = sesionDe(request); if (auth.error) return auth.error
    const aviso = bandeja(auth.usuario.id).find(a => a.id === params.id)
    if (!aviso) return fallo(404, 'AVISO_NO_EXISTE', 'El aviso ya no existe.')
    aviso.leido = true
    return new HttpResponse(null, { status: 204 })
  }),
]
