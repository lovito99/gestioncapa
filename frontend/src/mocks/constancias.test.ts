import { setupServer } from 'msw/node'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { crearConsultaConstancias } from './constancias'

const servidor = setupServer()
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }))
beforeEach(() => servidor.resetHandlers(crearConsultaConstancias()))
afterAll(() => servidor.close())

const consultar = (cuerpo: object) => fetch('http://localhost/api/publico/constancias/consulta',
  { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })

describe('HU-61: consulta de constancias por DNI', () => {
  it('lista las constancias con el DNI enmascarado, sin importar tildes ni mayúsculas', async () => {
    const respuesta = await consultar({ dni: '45871234', primerApellido: ' CCAHUANA ' })
    expect(respuesta.status).toBe(200)
    const datos = await respuesta.json()
    expect(datos).toMatchObject({ nombre: 'Rosa Elena Ccahuana Palomino', dniEnmascarado: '****1234' })
    expect(datos.constancias.map((c: { estado: string }) => c.estado)).toContain('ANULADO')
    expect(JSON.stringify(datos)).not.toContain('45871234')
  })

  it('responde igual si el DNI no existe o el apellido no coincide, y limita los intentos', async () => {
    expect((await consultar({ dni: '123', primerApellido: 'x' })).status).toBe(422)
    const otroApellido = await consultar({ dni: '45871234', primerApellido: 'Quispe' })
    const sinDni = await consultar({ dni: '00000000', primerApellido: 'Quispe' })
    expect(otroApellido.status).toBe(404)
    expect(await otroApellido.json()).toEqual(await sinDni.json())
    for (let i = 0; i < 2; i++) {
      expect((await consultar({ dni: '45871234', primerApellido: 'Ccahuana' })).status).toBe(200)
    }
    const bloqueada = await consultar({ dni: '45871234', primerApellido: 'Ccahuana' })
    expect(bloqueada.status).toBe(429)
    expect(Number(bloqueada.headers.get('Retry-After'))).toBeGreaterThan(0)
    expect(await bloqueada.json()).toMatchObject({ code: 'DEMASIADAS_CONSULTAS' })
  })
})
