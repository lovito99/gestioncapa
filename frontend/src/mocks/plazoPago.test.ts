import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { limiteSugerido, textoLimite } from '@/lib/plazoPago'
import { handlers } from './handlers'

const servidor = setupServer(...handlers)
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }))
afterAll(() => servidor.close())
afterEach(() => vi.useRealTimers())

const pedir = async (metodo: string, ruta: string, usuario = 'u-admin-1', cuerpo?: object) => {
  const respuesta = await fetch(`http://localhost/api${ruta}`, { method: metodo,
    headers: { Authorization: `Bearer demo-${usuario}`, 'Content-Type': 'application/json' },
    ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) })
  return { status: respuesta.status, datos: await respuesta.json() }
}

async function crearConPagoPrevio(limitePago?: string) {
  const alta = await pedir('POST', '/cursos', 'u-admin-1', { titulo: 'Plazo demo', descripcion: 'Curso de prueba', instructorId: 'i-1', horasLectivas: 10,
    limitePago, modalidad: 'PRESENCIAL', modalidadCobro: 'PREVIO', costo: 60, precioGeneral: 90, plazoPagoMinutos: 4320, cupos: 1, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Práctica' }] })
  expect(alta.status).toBe(201)
  expect((await pedir('POST', `/cursos/${alta.datos.id}/publicar`)).status).toBe(200)
  return alta.datos.id as string
}

describe('HU-60: fecha límite de pago', () => {
  it('muestra el límite en hora de Lima y sugiere dos horas antes de la primera sesión', () => {
    expect(textoLimite('2026-11-16T12:00:00Z')).toBe('16/11/2026 a las 7:00 a. m.')
    expect(limiteSugerido([{ fecha: '2026-11-23', horaInicio: '09:00', estado: 'PROGRAMADA' }, { fecha: '2026-11-16', horaInicio: '09:00', estado: 'PROGRAMADA' }]))
      .toBe('2026-11-16T12:00:00.000Z')
  })

  it('al quitar el cierre del alta recupera el vencimiento individual sin reiniciar la reserva', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const limite = new Date(Date.now() + 3600000).toISOString()
    const id = await crearConPagoPrevio(limite)
    const ruta = `/cursos/${id}`
    const vence = async () => (await pedir('GET', ruta, 'p-1')).datos.miInscripcion.venceEn
    expect((await pedir('POST', ruta + '/inscribirme', 'p-1')).status).toBe(201)
    expect(await vence()).toBe(limite)
    const original = new Date(Date.now() + 4320 * 60000).toISOString()
    vi.setSystemTime(Date.now() + 60000)
    expect((await pedir('PUT', ruta + '/plazo-pago', 'u-admin-1', { limite: null })).status).toBe(200)
    expect(await vence()).toBe(original)
  })

  it('libera el cupo al vencer, impide inscribirse y permite volver tras reabrir', async () => {
    const id = await crearConPagoPrevio()
    expect((await pedir('PUT', `/cursos/${id}/plazo-pago`, 'p-1', { limite: null })).status).toBe(403)
    expect((await pedir('PUT', `/cursos/${id}/plazo-pago`, 'u-admin-1', { limite: '2020-01-01T10:00:00-05:00' })).datos.fields).toHaveProperty('limite')
    const limite = new Date(Date.now() + 3600000).toISOString()
    expect((await pedir('PUT', `/cursos/${id}/plazo-pago`, 'u-admin-1', { limite })).status).toBe(200)
    expect((await pedir('POST', `/cursos/${id}/inscribirme`, 'p-1')).status).toBe(201)
    const inscrito = (await pedir('GET', `/cursos/${id}`, 'p-1')).datos
    expect(inscrito.miInscripcion.venceEn).toBe(limite)
    expect((await pedir('POST', `/cursos/${id}/reabrir-pago`, 'u-admin-1', { limite, cuposAdicionales: 0 })).datos.code).toBe('PAGO_NO_CERRADO')

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 7200000 })
    const vencido = (await pedir('GET', `/cursos/${id}`, 'p-1')).datos
    expect(vencido).toMatchObject({ inscrito: false, cuposDisponibles: 1, plazoPago: { cerrado: true, cupoLiberado: true } })
    expect((await pedir('POST', `/cursos/${id}/inscribirme`, 'p-7')).datos.code).toBe('PAGO_CERRADO')

    const nuevo = new Date(Date.now() + 3600000).toISOString()
    expect((await pedir('POST', `/cursos/${id}/reabrir-pago`, 'u-admin-1', { limite: nuevo, cuposAdicionales: -1 })).datos.fields).toHaveProperty('cuposAdicionales')
    expect((await pedir('POST', `/cursos/${id}/reabrir-pago`, 'u-admin-1', { limite: nuevo, cuposAdicionales: 2 })).datos).toMatchObject({ cupos: 3, plazoPago: { cerrado: false } })
    expect((await pedir('POST', `/cursos/${id}/inscribirme`, 'p-1')).status).toBe(201)
    expect((await pedir('GET', `/cursos/${id}`, 'p-1')).datos.miInscripcion.venceEn).toBe(nuevo)
  })
})
