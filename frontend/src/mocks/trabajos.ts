import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, nombreDe, sesionDe } from './comun'
import { inscripcionesCursosDemo } from './cursos'
import type { Entrega, Trabajo } from '@/servicios/trabajos'

type Guardado = { consigna: Trabajo['consigna']; entregas: Entrega[] }
const porCurso = new Map<string, Guardado>()
const del = (id: unknown) => porCurso.get(String(id)) ?? porCurso.set(String(id), { consigna: null, entregas: [] }).get(String(id))!
const archivos = new Map<string, string>()
/** 10 MB de PDF expresados en base64 (Figma 14/12, tamaño por confirmar). */
const MAXIMO_BASE64 = Math.ceil(10485760 / 3) * 4

const consignaValida = z.object({ descripcion: z.string().trim().min(1).max(2000), obligatorio: z.boolean(), limite: z.iso.date() }).strict()
const entregaValida = z.object({ archivo: z.string().trim().min(1).max(200), contenidoBase64: z.string().min(1) }).strict()
const notaValida = z.object({ nota: z.number().int().min(0).max(20), comentario: z.string().trim().max(1000) }).strict()
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })

export const handlersTrabajos = [
  http.get(`${API}/cursos/:id/trabajo`, ({ request, params }) => {
    const auth = sesionDe(request); if (auth.error) return auth.error
    const { consigna, entregas } = del(params.id)
    const agremiado = auth.usuario.rol === 'AGREMIADO'
    const sinEntregar = agremiado ? [] : [...inscripcionesCursosDemo.get(String(params.id)) ?? []]
      .filter(id => !entregas.some(e => e.agremiado.id === id)).map(id => ({ id, nombre: nombreDe(id) }))
    return HttpResponse.json({ consigna, miEntrega: entregas.find(e => agremiado && e.agremiado.id === auth.usuario.id) ?? null, entregas: agremiado ? [] : entregas, sinEntregar })
  }),
  http.put(`${API}/cursos/:id/trabajo`, async ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR']); if (auth.error) return auth.error
    const entrada = consignaValida.safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Completa la consigna y la fecha límite.')
    const guardado = del(params.id)
    guardado.consigna = entrada.data
    return HttpResponse.json({ consigna: entrada.data, miEntrega: null, entregas: guardado.entregas })
  }),
  http.post(`${API}/cursos/:id/trabajo/entregas`, async ({ request, params }) => {
    const auth = sesionDe(request, ['AGREMIADO']); if (auth.error) return auth.error
    if (!inscripcionesCursosDemo.get(String(params.id))?.has(auth.usuario.id)) return fallo(403, 'NO_INSCRITO', 'No estás inscrito en este curso.')
    const guardado = del(params.id)
    if (!guardado.consigna) return fallo(409, 'SIN_TRABAJO', 'Este curso aún no tiene trabajo.')
    if (guardado.consigna.limite < hoy()) return fallo(409, 'PLAZO_VENCIDO', 'El plazo de entrega ya venció.')
    const entrada = entregaValida.safeParse(await request.json())
    if (!entrada.success || !entrada.data.archivo.toLowerCase().endsWith('.pdf')) return fallo(422, 'FORMATO_NO_PERMITIDO', 'Sube un archivo PDF.')
    if (entrada.data.contenidoBase64.length > MAXIMO_BASE64) return fallo(422, 'ARCHIVO_MUY_GRANDE', 'El PDF no puede superar 10 MB.')
    const anterior = guardado.entregas.find(e => e.agremiado.id === auth.usuario.id)
    if (anterior?.calificacion) return fallo(409, 'YA_CALIFICADO', 'Tu trabajo ya fue calificado.')
    const entrega: Entrega = { id: anterior?.id ?? crypto.randomUUID(), agremiado: { id: auth.usuario.id, nombre: nombreDe(auth.usuario.id) },
      archivo: entrada.data.archivo, entregadoEn: new Date().toISOString(), calificacion: null }
    archivos.set(entrega.id, entrada.data.contenidoBase64)
    guardado.entregas = [...guardado.entregas.filter(e => e.id !== entrega.id), entrega]
    return HttpResponse.json(entrega, { status: 201 })
  }),
  http.get(`${API}/cursos/:id/trabajo/entregas/:entregaId/archivo`, ({ request, params }) => {
    const auth = sesionDe(request); if (auth.error) return auth.error
    const entrega = del(params.id).entregas.find(e => e.id === params.entregaId)
    if (!entrega || (auth.usuario.rol === 'AGREMIADO' && entrega.agremiado.id !== auth.usuario.id))
      return fallo(404, 'ENTREGA_NO_EXISTE', 'La entrega ya no existe.')
    const bytes = Uint8Array.from(atob(archivos.get(entrega.id) ?? ''), c => c.charCodeAt(0))
    return new HttpResponse(bytes, { headers: { 'Content-Type': 'application/pdf' } })
  }),
  http.put(`${API}/cursos/:id/trabajo/entregas/:entregaId/calificacion`, async ({ request, params }) => {
    const auth = sesionDe(request, ['INSTRUCTOR', 'ADMIN']); if (auth.error) return auth.error
    const entrada = notaValida.safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'La nota va de 0 a 20.', { nota: 'Ingresa un número entero de 0 a 20' })
    const entrega = del(params.id).entregas.find(e => e.id === params.entregaId)
    if (!entrega) return fallo(404, 'ENTREGA_NO_EXISTE', 'La entrega ya no existe.')
    entrega.calificacion = entrada.data
    return HttpResponse.json(entrega)
  }),
]
