import { setupServer } from 'msw/node'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { handlers } from './handlers'

const api = 'http://localhost/api'
const servidor = setupServer(...handlers)
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }))
afterAll(() => servidor.close())

const pedir = (ruta: string, usuario: string, metodo = 'GET', cuerpo?: unknown) => fetch(`${api}${ruta}`, {
  method: metodo,
  headers: { Authorization: `Bearer demo-${usuario}`, 'Content-Type': 'application/json' },
  ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
})

describe('HU-59: contrato simulado', () => {
  it('el registro guarda los datos académicos y el perfil los devuelve y actualiza', async () => {
    const { revision } = await (await pedir('/legal/vigente', 'nadie')).json()
    const alta = await pedir('/auth/registro', 'nadie', 'POST', {
      dni: '70112233', nombres: 'Elena', apellidos: 'Huamán', email: 'elena@demo.pe', celular: '984111222', password: 'abcdefgh',
      revisionLegal: revision, aceptaPrivacidad: true, aceptaTerminos: true,
      gradoAcademico: 'BACHILLER', especialidad: 'Historia', tieneTitulo: false,
    })
    expect(alta.status).toBe(201)
    const { usuario } = await alta.json()
    expect(await (await pedir('/perfil', usuario.id)).json()).toMatchObject({ gradoAcademico: 'BACHILLER', especialidad: 'Historia', tieneTitulo: false })

    const sinNumero = await pedir('/perfil/academico', usuario.id, 'PATCH', { gradoAcademico: 'MAESTRIA', especialidad: 'Historia', tieneTitulo: true })
    expect(sinNumero.status).toBe(422)
    expect((await sinNumero.json()).fields).toHaveProperty('numeroTitulo')

    const cambio = await pedir('/perfil/academico', usuario.id, 'PATCH', { gradoAcademico: 'MAESTRIA', especialidad: 'Historia', tieneTitulo: true, numeroTitulo: '055-P' })
    expect(await cambio.json()).toMatchObject({ gradoAcademico: 'MAESTRIA', numeroTitulo: '055-P' })
  })

  it('el administrador ve grado y especialidad de los inscritos', async () => {
    const lista = await (await pedir('/clases/c-1/inscritos', 'u-coord-1')).json()
    expect(lista.find((p: { id: string }) => p.id === 'p-1')).toMatchObject({ gradoAcademico: 'LICENCIATURA', especialidad: 'Educación primaria' })
  })
})
