import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { expect, test } from '../../ayud/prueba'
import { cuentaReal } from '../../ayud/datos'
import { entornoBackendReal } from '../../ayud/entornoReal'
import { pngPortada } from '../../ayud/portadas'
import { apiReal } from '../../ayud/rutas'

const { FRONTEND_URL: origenCatalogo, webCpppOrigen: origenWeb } = entornoBackendReal
let webCppp: Server

test.beforeAll(async () => {
  const ejemplo = await readFile('docs/esp/ejemplos/cursosWebCppp.html', 'utf8')
  const pagina = ejemplo.replace('https://capacitaciones.example.org', origenCatalogo)
  webCppp = createServer((_solicitud, respuesta) => {
    respuesta.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(pagina)
  })
  const { hostname, port } = new URL(origenWeb)
  const escuchando = once(webCppp, 'listening')
  webCppp.listen(Number(port), hostname)
  await escuchando
})

test.afterAll(async () => {
  if (webCppp?.listening) await webCppp[Symbol.asyncDispose]()
})

test('HU-56: la web institucional lee las tarjetas, abre la ficha y retira el curso al recargar', async ({ page, request }) => {
  const alta = await request.post(`${apiReal}/auth/login`, { data: cuentaReal })
  expect(alta.ok()).toBeTruthy()
  const headers = { Authorization: `Bearer ${(await alta.json()).token}` }
  const instructores = await request.get(`${apiReal}/cursos/instructores`, { headers })
  const [{ id: instructorId }] = await instructores.json() as { id: string }[]
  const ahora = Date.now()
  const fecha = (dias: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(ahora + dias * 86400000)
  const titulo = `HU-56 & aula ${ahora}`
  const datos = {
    titulo, descripcion: 'Curso de prueba para la web institucional.', instructorId, modalidad: 'PRESENCIAL',
    fechaInicio: fecha(7), fechaFin: fecha(12), horasLectivas: 8, cupos: 30, costo: 30, modalidadCobro: 'PREVIO',
    plazoPagoMinutos: 60, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Material del curso' }],
  }
  const crear = async (entrada: object) => {
    const respuesta = await request.post(`${apiReal}/cursos`, { headers, data: { ...datos, ...entrada } })
    expect(respuesta.status(), await respuesta.text()).toBe(201)
    const { id } = await respuesta.json() as { id: string }
    expect((await request.post(`${apiReal}/cursos/${id}/publicar`, { headers })).ok()).toBeTruthy()
    return id
  }
  const conRespaldo = `${titulo} con ilustración`
  await crear({ titulo: conRespaldo, costo: 0, modalidadCobro: 'GRATUITO', plazoPagoMinutos: null })
  const id = await crear({ portada: { nombre: 'portada.png', tipo: 'image/png', contenidoBase64: pngPortada(1280, 720).toString('base64') } })
  await page.setViewportSize({ width: 360, height: 800 })

  const carga = page.waitForResponse(respuesta => new URL(respuesta.url()).pathname === '/api/publico/cursos/vigentes')
  await page.goto(origenWeb)
  const listado = await carga
  expect(listado.headers()['access-control-allow-origin']).toBe(origenWeb)
  expect(listado.headers()['access-control-allow-credentials']).toBeUndefined()
  const enlace = page.getByRole('link', { name: titulo, exact: true })
  const tarjeta = page.getByRole('listitem').filter({ has: enlace })
  await expect(tarjeta).toContainText(/Presencial/)
  await expect(tarjeta).toContainText(/Tarifa CPPP.*30/)
  const formato = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'UTC' })
  await expect(tarjeta).toContainText(formato.formatRange(new Date(fecha(7)), new Date(fecha(12))))
  const imagen = tarjeta.locator('img')
  await expect(imagen).toHaveAttribute('src', new RegExp(`/api/publico/cursos/${id}/portada/.+/tarjeta$`))
  await expect.poll(() => imagen.evaluate((elemento: HTMLImageElement) => elemento.naturalWidth)).toBeGreaterThan(0)
  const respaldo = page.getByRole('listitem').filter({ hasText: conRespaldo }).locator('img')
  await expect(respaldo).toHaveAttribute('src', `${origenCatalogo}/portadas/vino.jpg`)
  await respaldo.scrollIntoViewIfNeeded()
  await expect.poll(() => respaldo.evaluate((elemento: HTMLImageElement) => elemento.naturalWidth)).toBeGreaterThan(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  await enlace.click()
  await expect(page).toHaveURL(`${origenCatalogo}/capacitaciones/${id}`)
  await page.getByRole('button', { name: 'Inscribirme', exact: true }).click()
  await expect(page).toHaveURL(`${origenCatalogo}/login?curso=${id}`)

  const cancelacion = await request.post(`${apiReal}/admin/cursos/${id}/convocatoria/decidir`, {
    headers, data: { decision: 'CANCELADA', version: 0, motivo: 'Prueba de actualización institucional.' },
  })
  expect(cancelacion.ok(), await cancelacion.text()).toBeTruthy()
  await page.goto(origenWeb)
  await expect(page.getByRole('link', { name: conRespaldo, exact: true })).toBeVisible()
  await expect(enlace).toHaveCount(0)

  const externo = await request.get(`${apiReal}/publico/cursos/vigentes`, { headers: { origin: 'https://ajeno.example.org' } })
  expect(externo.headers()['access-control-allow-origin']).toBeUndefined()
  for (const ruta of ['/publico/cursos', '/inicio']) {
    const respuesta = await request.get(`${apiReal}${ruta}`, { headers: { origin: origenWeb } })
    expect(respuesta.headers()['access-control-allow-origin'], ruta).not.toBe(origenWeb)
  }
})
