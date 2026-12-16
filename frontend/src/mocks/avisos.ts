import { http, HttpResponse } from 'msw'
import type { Aviso } from '@/servicios/avisos'
import { rechazoLegalDemo } from './legal'

const api = import.meta.env.VITE_API_URL ?? '/api'
const bandejas = new Map<string, Aviso[]>()
let siguiente = 1

export function avisar(usuarioId: string, tipo: Aviso['tipo'], nombre: string, cursoId: string | null, claseId: string | null = null) {
  const lista = bandejas.get(usuarioId) ?? []
  lista.unshift({ id: String(siguiente++), tipo, nombre, cursoId, claseId, creadoEn: new Date().toISOString(), leidoEn: null })
  bandejas.set(usuarioId, lista)
}

const sinSesion = () => HttpResponse.json({ code: 'NO_AUTENTICADO', message: 'Inicia sesión.' }, { status: 401 })

export const handlersAvisos = (usuarioDe: (request: Request) => { id: string; rol: string } | undefined) => [
  http.get(`${api}/notificaciones`, ({ request }) => {
    const usuario = usuarioDe(request)
    if (!usuario) return sinSesion()
    const legal = rechazoLegalDemo(usuario)
    if (legal) return legal
    const consulta = new URL(request.url).searchParams
    const limite = Number(consulta.get('limite') ?? 15)
    const antesDe = consulta.get('antesDe')
    if (!Number.isInteger(limite) || limite < 1 || limite > 50 || (antesDe !== null && !/^[1-9]\d{0,17}$/.test(antesDe))) {
      return HttpResponse.json({ code: 'VALIDACION', message: 'Revisa la página solicitada.' }, { status: 422 })
    }
    const lista = bandejas.get(usuario.id) ?? []
    const filas = antesDe ? lista.filter(aviso => Number(aviso.id) < Number(antesDe)) : lista
    return HttpResponse.json({
      items: filas.slice(0, limite),
      noLeidas: lista.filter(aviso => !aviso.leidoEn).length,
      siguiente: filas.length > limite ? filas[limite - 1]!.id : null,
    })
  }),
  http.put(`${api}/notificaciones/:id/lectura`, ({ request, params }) => {
    const usuario = usuarioDe(request)
    if (!usuario) return sinSesion()
    const legal = rechazoLegalDemo(usuario)
    if (legal) return legal
    const aviso = bandejas.get(usuario.id)?.find(item => item.id === params.id)
    if (!aviso) return HttpResponse.json({ code: 'AVISO_NO_EXISTE', message: 'El aviso no está disponible.' }, { status: 404 })
    aviso.leidoEn ??= new Date().toISOString()
    return HttpResponse.json({ leidoEn: aviso.leidoEn })
  }),
]
