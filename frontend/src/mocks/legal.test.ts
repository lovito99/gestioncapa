import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { setupServer } from 'msw/node'
import { usuarios } from './datos'
import { handlers } from './handlers'
import { publicarLegalDemo, reiniciarLegalDemo } from './legal'

const servidor = setupServer(...handlers)
const revision = '57c54000-0000-4000-8000-000000000002'
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }))
afterAll(() => servidor.close())
beforeEach(() => reiniciarLegalDemo())
const llamar = (ruta: string, method = 'GET', cuenta = 'p-1', datos?: object) => fetch(`http://localhost/api${ruta}`, {
  method, headers: { Authorization: `Bearer demo-${cuenta}`, 'Content-Type': 'application/json' },
  ...(datos ? { body: JSON.stringify(datos) } : {}),
})

it('B4/B5: publicar exige renovar sin perder lectura o sesión; aceptar es idempotente', async () => {
  const anterior = await (await llamar('/legal/vigente')).json()
  expect(anterior.terminos.huella).toMatch(/^[a-f0-9]{64}$/)
  publicarLegalDemo({ ...anterior, revision, terminos: { ...anterior.terminos, version: 'demo-2', contenido: 'Otra versión sintética.' } })
  const bloqueada = await llamar('/participante/clases')
  expect(bloqueada.status).toBe(403)
  expect((await bloqueada.json()).code).toBe('CONSENTIMIENTO_PENDIENTE')
  for (const ruta of ['/inicio', '/perfil', '/certificados/DEMO-HU18-MARIA-SEGURIDAD/documento']) {
    const respuesta = await llamar(ruta)
    expect(respuesta.status).toBe(403)
    expect((await respuesta.json()).code).toBe('CONSENTIMIENTO_PENDIENTE')
  }
  expect((await llamar('/perfil', 'PATCH', 'p-1', { celular: '987654321' })).status).toBe(403)
  for (const [ruta, metodo] of [
    ['/perfil/academico', 'PATCH'], ['/notificaciones', 'GET'], ['/notificaciones/1/lectura', 'PUT'],
  ] as const) {
    const respuesta = await llamar(ruta, metodo, 'p-1', metodo === 'GET' ? undefined : {})
    expect(respuesta.status, ruta).toBe(403)
    expect((await respuesta.json()).code).toBe('CONSENTIMIENTO_PENDIENTE')
  }
  const me = await llamar('/auth/me')
  expect(me.status).toBe(200)
  expect((await me.json()).consentimiento.requiereAceptacion).toBe(true)
  expect((await llamar('/legal/versiones/' + anterior.revision)).status).toBe(200)
  expect((await llamar('/clases', 'GET', 'u-coord-1')).status).toBe(200)
  const aceptar = () => llamar('/auth/consentimientos', 'POST', 'p-1', { revisionLegal: revision, aceptaTerminos: true, aceptaPrivacidad: true })
  const respuestas = await Promise.all([aceptar(), aceptar()])
  expect(respuestas.map(r => r.status)).toEqual([200, 200])
  const [a, b] = await Promise.all(respuestas.map(r => r.json()))
  expect(a).toEqual(b)
  expect(a.aceptadaEnLima).toMatch(/-05:00$/)
  expect((await llamar('/participante/clases')).status).toBe(200)
  expect((await llamar('/inicio')).status).toBe(200)
  expect((await llamar('/perfil')).status).toBe(200)
  expect((await llamar('/notificaciones')).status).toBe(200)
})

it('la cuenta nueva acepta la revisión antes de cambiar su contraseña temporal', async () => {
  const cuenta = {
    id: 'temporal-hu57', nombre: 'Docente', rol: 'AGREMIADO', cargo: 'Agremiado',
    email: 'temporal-hu57@prueba.local', password: 'Temporal123', debeCambiarContrasena: true,
  } as const
  usuarios.push(cuenta)
  try {
    const cambiar = () => llamar('/auth/contrasena-temporal', 'POST', cuenta.id, { password: 'Definitiva123' })
    const bloqueo = await cambiar()
    expect(bloqueo.status).toBe(403)
    expect((await bloqueo.json()).code).toBe('CONSENTIMIENTO_PENDIENTE')
    const { revision } = await (await llamar('/legal/vigente')).json()
    const aceptar = await llamar('/auth/consentimientos', 'POST', cuenta.id, {
      revisionLegal: revision, aceptaTerminos: true, aceptaPrivacidad: true,
    })
    expect(aceptar.status).toBe(200)
    expect((await cambiar()).status).toBe(204)
    expect((await (await llamar('/auth/me', 'GET', cuenta.id)).json()).usuario.debeCambiarContrasena).toBeUndefined()
  } finally {
    usuarios.splice(usuarios.indexOf(cuenta), 1)
  }
})

it('B1/B6: no acepta falsas decisiones, otra identidad ni revisión obsoleta', async () => {
  const actual = await (await llamar('/legal/vigente')).json()
  const entrada = { revisionLegal: actual.revision, aceptaTerminos: true, aceptaPrivacidad: true }
  for (const cambio of [{ aceptaTerminos: false }, { usuarioId: 'p-7' }]) {
    expect((await llamar('/auth/consentimientos', 'POST', 'p-1', { ...entrada, ...cambio })).status).toBe(422)
  }
  expect((await llamar('/auth/consentimientos', 'POST', 'p-1', { ...entrada, revisionLegal: revision })).status).toBe(409)
  expect((await llamar('/auth/consentimientos', 'POST', 'u-coord-1', entrada)).status).toBe(403)
  expect((await llamar('/legal/versiones/invalida')).status).toBe(422)
  expect((await llamar('/legal/versiones/' + revision)).status).toBe(404)
})

it('B7: nuevas ventanas recuperan la revisión demo y el historial sintético', async () => {
  const memoria = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (clave: string) => memoria.get(clave) ?? null,
    setItem: (clave: string, valor: string) => { memoria.set(clave, valor) } })
  try {
    reiniciarLegalDemo()
    const inicial = await (await llamar('/legal/vigente')).json()
    publicarLegalDemo({ ...inicial, revision })
    await llamar('/auth/consentimientos', 'POST', 'p-1', { revisionLegal: revision, aceptaTerminos: true, aceptaPrivacidad: true })
    const guardado = memoria.get('gc.demo.legal')!
    reiniciarLegalDemo()
    memoria.set('gc.demo.legal', guardado)
    expect((await (await llamar('/legal/vigente')).json()).revision).toBe(revision)
    expect((await (await llamar('/auth/me')).json()).consentimiento.revisionAceptada).toBe(revision)
    expect((await llamar('/legal/versiones/' + inicial.revision)).status).toBe(200)
    const historial = JSON.parse(guardado).aceptaciones.find(([id]: [string]) => id === 'p-1')[1]
    expect(historial).toHaveLength(2)
  } finally { vi.unstubAllGlobals(); reiniciarLegalDemo() }
})
