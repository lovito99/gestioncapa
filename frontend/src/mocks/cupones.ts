import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, sesionDe } from './comun'
import { cursosSimulados, inscripcionesCursosDemo } from './cursos'
import { pagoPorId } from './pagos'
import type { Cupon, Paquete } from '@/servicios/cupones'

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
const listaCupones: Cupon[] = [
  { id: 'cu-1', codigo: 'DOCENTE20', tipo: 'PORCENTAJE', valor: 20, usosTotales: 20, usosDisponibles: 10, venceEl: '2099-12-31' },
  { id: 'cu-2', codigo: 'PASADO10', tipo: 'PORCENTAJE', valor: 10, usosTotales: 40, usosDisponibles: 5, venceEl: '2020-01-01' },
  { id: 'cu-3', codigo: 'ANIVERSARIO', tipo: 'MONTO', valor: 20, usosTotales: 20, usosDisponibles: 0, venceEl: '2099-12-15' },
]
const listaPaquetes: Paquete[] = []
const aplicados = new Set<string>()
const cuponValido = z.object({ codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,20}$/), tipo: z.enum(['PORCENTAJE', 'MONTO']),
  valor: z.number().positive().max(100000), usos: z.number().int().min(1).max(10000), venceEl: z.iso.date() }).strict()
  .refine(c => c.tipo === 'MONTO' || (Number.isInteger(c.valor) && c.valor <= 100))
const paqueteValido = z.object({ nombre: z.string().trim().min(1).max(120), precio: z.number().positive().max(100000),
  cursoIds: z.array(z.string()).min(2).max(10), activo: z.boolean().default(true) }).strict()

const cursosDe = (ids: string[]) => cursosSimulados.filter(c => ids.includes(c.id)).map(c => ({ id: c.id, titulo: c.titulo, costo: c.costo }))

async function guardarCupon(request: Request, id?: string) {
  const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
  const entrada = cuponValido.safeParse(await request.json())
  if (!entrada.success) return fallo(422, 'VALIDACION', 'Revisa el código, el descuento, los usos y la fecha.')
  const { usos, ...datos } = entrada.data
  const actual = listaCupones.find(c => c.id === id)
  if (id && !actual) return fallo(404, 'CUPON_NO_EXISTE', 'El cupón no existe.')
  if (listaCupones.some(c => c.id !== id && c.codigo === datos.codigo)) return fallo(409, 'CUPON_DUPLICADO', 'Ya existe un cupón con ese código.')
  const gastados = actual ? actual.usosTotales - actual.usosDisponibles : 0
  if (usos < gastados) return fallo(422, 'VALIDACION', `Este cupón ya se usó ${gastados} veces.`)
  const cupon = { ...datos, id: actual?.id ?? crypto.randomUUID(), usosTotales: usos, usosDisponibles: usos - gastados }
  if (actual) Object.assign(actual, cupon)
  else listaCupones.push(cupon)
  return HttpResponse.json(cupon, { status: actual ? 200 : 201 })
}

async function guardarPaquete(request: Request, id?: string) {
  const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
  const entrada = paqueteValido.safeParse(await request.json())
  const cursos = entrada.success ? cursosDe(entrada.data.cursoIds) : []
  if (!entrada.success || cursos.length < 2) return fallo(422, 'VALIDACION', 'El paquete necesita nombre, precio y al menos dos cursos distintos.')
  const actual = listaPaquetes.find(p => p.id === id)
  if (id && !actual) return fallo(404, 'PAQUETE_NO_EXISTE', 'El paquete no existe.')
  const { nombre, precio, activo } = entrada.data
  const paquete = { id: actual?.id ?? crypto.randomUUID(), nombre, precio, activo, cursos }
  if (actual) Object.assign(actual, paquete)
  else listaPaquetes.push(paquete)
  return HttpResponse.json(paquete, { status: actual ? 200 : 201 })
}

export const handlersCupones = [
  http.get(`${API}/cupones`, ({ request }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    return HttpResponse.json(listaCupones)
  }),
  http.post(`${API}/cupones`, ({ request }) => guardarCupon(request)),
  http.put(`${API}/cupones/:id`, ({ request, params }) => guardarCupon(request, String(params.id))),
  http.post(`${API}/pagos/:id/cupon`, async ({ request, params }) => {
    const auth = sesionDe(request, ['AGREMIADO']); if (auth.error) return auth.error
    const { codigo } = await request.json() as { codigo?: string }
    const cupon = listaCupones.find(c => c.codigo === codigo?.trim().toUpperCase())
    if (!cupon) return fallo(404, 'CUPON_NO_EXISTE', 'El cupón no existe.')
    if (cupon.venceEl < hoy()) return fallo(409, 'CUPON_VENCIDO', 'Este cupón venció.')
    if (cupon.usosDisponibles < 1) return fallo(409, 'CUPON_AGOTADO', 'El cupón ya no tiene usos disponibles.')
    if (aplicados.has(String(params.id))) return fallo(409, 'CUPON_YA_APLICADO', 'Este pago ya tiene un cupón.')
    aplicados.add(String(params.id))
    cupon.usosDisponibles -= 1
    // Sin una orden simulada se usa S/ 100; el real calcula sobre la orden
    const pago = pagoPorId(String(params.id))
    const precioCentimos = pago?.importeCentimos ?? 10000
    const descuentoCentimos = Math.min(precioCentimos, cupon.tipo === 'MONTO' ? Math.round(cupon.valor * 100) : Math.round(precioCentimos * cupon.valor / 100))
    const totalCentimos = precioCentimos - descuentoCentimos
    if (pago) pago.importeCentimos = totalCentimos
    return HttpResponse.json({ codigo: cupon.codigo, precioCentimos, descuentoCentimos, totalCentimos })
  }),
  http.get(`${API}/paquetes`, ({ request }) => {
    const auth = sesionDe(request); if (auth.error) return auth.error
    return HttpResponse.json(auth.usuario.rol === 'ADMIN' ? listaPaquetes : listaPaquetes.filter(p => p.activo))
  }),
  http.post(`${API}/paquetes`, ({ request }) => guardarPaquete(request)),
  http.put(`${API}/paquetes/:id`, ({ request, params }) => guardarPaquete(request, String(params.id))),
  http.post(`${API}/paquetes/:id/comprar`, ({ request, params }) => {
    const auth = sesionDe(request, ['AGREMIADO']); if (auth.error) return auth.error
    const paquete = listaPaquetes.find(p => p.id === params.id && p.activo)
    if (!paquete) return fallo(404, 'PAQUETE_NO_EXISTE', 'El paquete ya no está disponible.')
    if (paquete.cursos.every(c => inscripcionesCursosDemo.get(c.id)?.has(auth.usuario.id))) return fallo(409, 'YA_INSCRITO', 'Ya estás inscrito en todos los cursos del paquete.')
    for (const c of paquete.cursos) inscripcionesCursosDemo.set(c.id, (inscripcionesCursosDemo.get(c.id) ?? new Set()).add(auth.usuario.id))
    return HttpResponse.json({ inscritos: paquete.cursos.length }, { status: 201 })
  }),
]
