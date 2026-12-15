import { apiReal } from '../../ayud/rutas'
import { expect, test } from '../../ayud/prueba'
import { cuentaReal, cuentas } from '../../ayud/datos'
import { confirmarInscripcion } from '../../ayud/cobroInscripcion'
import { entrar } from '../../ayud/sesion'

test('HU-31: abrir la campana mantiene los pendientes y abrir el aviso registra la lectura', async ({ page, context }) => {
  test.setTimeout(90000)
  const titulo = 'Taller HU31 ' + Date.now()
  await entrar(page, cuentaReal)
  const id = await page.evaluate(async titulo => {
    const headers = { Authorization: 'Bearer ' + sessionStorage.getItem('gc.token'), 'Content-Type': 'application/json' }
    const instructores = await (await fetch('/api/cursos/instructores', { headers })).json()
    const respuesta = await fetch('/api/cursos', { method: 'POST', headers, body: JSON.stringify({
      titulo, instructorId: instructores[0].id, horasLectivas: 8, modalidad: 'PRESENCIAL', costo: 0, modalidadCobro: 'GRATUITO',
      cupos: 5, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Tema' }],
    }) })
    if (!respuesta.ok) throw new Error(await respuesta.text())
    const curso = await respuesta.json()
    const publicado = await fetch('/api/cursos/' + curso.id + '/publicar', { method: 'POST', headers, body: '{}' })
    if (!publicado.ok) throw new Error(await publicado.text())
    return curso.id as string
  }, titulo)
  const lector = await context.newPage()
  await lector.setViewportSize({ width: 360, height: 800 })
  await entrar(lector, cuentas.part)
  await lector.goto('/cursos/' + id)
  const campana = lector.getByRole('button', { name: /^Notificaciones/ })
  await expect(campana).toHaveAccessibleName(/\d+ sin leer/)
  const inicial = Number((await campana.getAttribute('aria-label'))?.match(/\d+/)?.[0])
  await confirmarInscripcion(lector, false)
  await expect(campana).toHaveAccessibleName(`Notificaciones, ${inicial + 1} sin leer`)
  await lector.goto('/inicio')
  await campana.click()
  const panel = lector.getByRole('dialog', { name: 'Notificaciones' })
  const aviso = panel.getByRole('button').filter({ hasText: titulo })
  await expect(aviso).toContainText('Inscripción confirmada')
  await expect(aviso).toContainText('Sin leer')
  expect(await lector.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await lector.keyboard.press('Escape')
  await expect(campana).toBeFocused()
  await expect(campana).toHaveAccessibleName(`Notificaciones, ${inicial + 1} sin leer`)
  await campana.click()
  await lector.route('**/api/notificaciones/*/lectura', route => route.fulfill({ status: 503, json: { code: 'ERROR', message: 'Intenta nuevamente.' } }), { times: 1 })
  await aviso.click()
  await expect(panel.getByRole('alert')).toContainText('Intenta nuevamente.')
  await expect(aviso).toContainText('Sin leer')
  await aviso.click()
  await expect(lector).toHaveURL('/cursos/' + id)
  await expect(campana).toHaveAccessibleName(`Notificaciones, ${inicial} sin leer`)
  await lector.reload()
  await campana.click()
  await expect(aviso).toContainText('Leído')
  await page.getByRole('button', { name: /^Notificaciones/ }).click()
  await expect(page.getByRole('dialog', { name: 'Notificaciones' })).not.toContainText(titulo)
})

test('HU-31: la cancelación lleva al detalle de la clase y conserva la inscripción sin leer', async ({ page, request }) => {
  const login = await request.post(apiReal + '/auth/login', { data: cuentas.coord })
  const headers = { Authorization: 'Bearer ' + (await login.json()).token }
  const instructores = await (await request.get(apiReal + '/cursos/instructores', { headers })).json()
  const nombre = 'Encuentro HU31 ' + Date.now()
  const alta = await request.post(apiReal + '/clases', { headers, data: {
    instructorId: instructores[0].id, nombre, fecha: '2036-09-03', horaInicio: '10:00', horaFin: '11:00', lugar: 'Sede central',
  } })
  expect(alta.status()).toBe(201)
  const id = (await alta.json()).id
  const ruta = apiReal + '/clases/' + id
  await entrar(page, cuentas.luz)
  expect((await request.post(ruta + '/inscritos', { headers, data: { email: cuentas.luz.email } })).status()).toBe(201)
  expect((await request.post(ruta + '/cancelar', { headers, data: { motivo: 'Cierre temporal de la sede' } })).status()).toBe(200)
  const campana = page.getByRole('button', { name: /^Notificaciones/ })
  await campana.click()
  const panel = page.getByRole('dialog', { name: 'Notificaciones' })
  const avisos = panel.getByRole('button').filter({ hasText: nombre })
  await avisos.filter({ hasText: 'Sesión cancelada' }).click()
  await expect(page).toHaveURL('/participante/clases/' + id)
  await expect(page.getByText(/Cierre temporal de la sede/)).toBeVisible()
  await campana.click()
  await expect(avisos.filter({ hasText: 'Inscripción en clase' })).toContainText('Sin leer')
  await expect(avisos.filter({ hasText: 'Sesión cancelada' })).toContainText('Leído')
})
