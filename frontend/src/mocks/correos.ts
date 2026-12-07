import { http, HttpResponse } from 'msw'
import type { AvisoCorreo } from '@/servicios/notificacionesCorreo'

const api = import.meta.env.VITE_API_URL ?? '/api'

const hace = (horas: number) => new Date(Date.now() - horas * 3600000).toISOString()
const fallido = (id: string, tipo: AvisoCorreo['tipo'], destinatario: string, intentos: number, ultimoError: string, horas: number): AvisoCorreo =>
  ({ id, tipo, destinatario, estado: 'FALLIDO', cursoId: 'cur-1', pagoId: null, intentos, creadoEn: hace(horas), enviadoEn: null, proximoIntentoEn: null, ultimoError })

const iniciales = () => [
  fallido('correo-1', 'COMPROBANTE', 'maria.quispe@demo.pe', 3, 'SMTP_INTENTOS_AGOTADOS', 5),
  fallido('correo-2', 'CONSTANCIA_EMITIDA', 'jose.condori@demo.pe', 1, 'SMTP_RECHAZADO', 2),
]
let avisos = iniciales()

export function reiniciarCorreos() { avisos = iniciales() }

type Exigir = (peticion: Request) => Response | undefined

export const handlersCorreos = (exigirAdmin: Exigir) => [
  http.get(`${api}/admin/notificaciones/correo`, ({ request }) => {
    const rechazo = exigirAdmin(request)
    if (rechazo) return rechazo
    const consulta = new URL(request.url).searchParams
    const pagina = Number(consulta.get('pagina') ?? 1)
    const filtrados = avisos.filter(a => (!consulta.get('tipo') || a.tipo === consulta.get('tipo')) && (!consulta.get('estado') || a.estado === consulta.get('estado')))
    const pendientes = avisos.filter(a => a.estado === 'PENDIENTE')
    return HttpResponse.json({
      items: filtrados.slice((pagina - 1) * 20, pagina * 20), pagina, haySiguiente: filtrados.length > pagina * 20, habilitado: false,
      resumen: { pendientes: pendientes.length, fallidos: avisos.filter(a => a.estado === 'FALLIDO').length, inciertos: 0, pendienteDesde: pendientes[0]?.creadoEn ?? null },
    })
  }),
  http.post(`${api}/admin/notificaciones/correo/:id/reintentar`, ({ request, params }) => {
    const rechazo = exigirAdmin(request)
    if (rechazo) return rechazo
    const aviso = avisos.find(a => a.id === params.id)
    if (!aviso) return HttpResponse.json({ code: 'AVISO_NO_EXISTE', message: 'El aviso no existe.' }, { status: 404 })
    if (aviso.estado !== 'FALLIDO') return HttpResponse.json({ code: 'AVISO_NO_REINTENTABLE', message: 'Solo se reintentan los envíos fallidos.' }, { status: 409 })
    Object.assign(aviso, { estado: 'PENDIENTE', ultimoError: null, proximoIntentoEn: new Date().toISOString() })
    return new HttpResponse(null, { status: 202 })
  }),
]
