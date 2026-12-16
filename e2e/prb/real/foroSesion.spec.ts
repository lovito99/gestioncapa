import { expect, test } from '../../ayud/prueba'
import { cuentaReal, cuentas } from '../../ayud/datos'
import { apiReal } from '../../ayud/rutas'
import { entrar } from '../../ayud/sesion'
import { confirmarInscripcion } from '../../ayud/cobroInscripcion'

test('HU-25: preguntar, responder y moderar en la ficha privada de la sesión', async ({ request, page, context }) => {
  test.setTimeout(90000)
  const login = await request.post(apiReal + '/auth/login', { data: cuentaReal })
  const headers = { Authorization: 'Bearer ' + (await login.json()).token }
  const instructores = await (await request.get(apiReal + '/cursos/instructores', { headers })).json() as { id: string; nombre: string }[]
  const instructorId = instructores.find(persona => persona.nombre === 'Carlos Mendoza Ríos')!.id
  const curso = await request.post(apiReal + '/cursos', { headers, data: {
    titulo: 'Taller de evaluación HU25 ' + Date.now(), instructorId, horasLectivas: 8, modalidad: 'PRESENCIAL',
    costo: 0, modalidadCobro: 'GRATUITO', cupos: 10, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Evaluación' }],
  } })
  expect(curso.status()).toBe(201)
  const ficha = '/cursos/' + (await curso.json()).id
  expect((await request.post(apiReal + ficha + '/publicar', { headers })).ok()).toBeTruthy()
  const sesion = await request.post(apiReal + ficha + '/sesiones', { headers, data: {
    nombre: 'Rúbricas', fecha: '2036-07-15', horaInicio: '09:00', horaFin: '10:00', lugar: 'Sede central',
  } })
  expect(sesion.status()).toBe(201)

  const abrir = { name: /Foro de preguntas/ }
  const pregunta = '¿Cómo se aplica la rúbrica?'
  const respuesta = 'Revisaremos un ejemplo en clase.'
  await page.setViewportSize({ width: 320, height: 800 })
  await entrar(page, cuentas.part)
  await page.goto(ficha)
  await expect(page.getByText('Rúbricas', { exact: false }).first()).toBeVisible()
  await expect(page.getByRole('button', abrir)).toHaveCount(0)
  await confirmarInscripcion(page, false)
  await page.getByRole('button', abrir).click()
  const enviar = page.getByRole('button', { name: 'Publicar pregunta' })
  await expect(enviar).toBeDisabled()
  await page.getByLabel('Tu pregunta').fill(pregunta)
  await enviar.click()
  await expect(page.getByText(pregunta, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Eliminar mensaje' })).toHaveCount(0)
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }

  const docente = await context.newPage()
  await entrar(docente, cuentas.instr)
  await docente.goto(ficha)
  await docente.getByRole('button', abrir).press('Enter')
  await docente.getByRole('button', { name: 'Responder', exact: true }).click()
  await expect(docente.getByLabel('Tu respuesta')).toBeFocused()
  await docente.getByLabel('Tu respuesta').fill(respuesta)
  await docente.getByRole('button', { name: 'Publicar respuesta' }).click()
  await expect(docente.getByText(respuesta)).toBeVisible()

  await page.getByRole('button', { name: 'Responder', exact: true }).click()
  await page.getByLabel('Tu respuesta').fill('Gracias')
  const admin = await context.newPage()
  await entrar(admin, cuentaReal)
  await admin.goto(ficha)
  await admin.getByRole('button', abrir).click()
  await expect(admin.getByText(respuesta)).toBeVisible()
  await expect(admin.getByLabel('Tu pregunta')).toHaveCount(0)
  await admin.getByRole('article').filter({ hasNotText: respuesta }).getByRole('button', { name: 'Eliminar mensaje' }).click()
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Eliminar', exact: true }).click()
  await expect(admin.getByText('Pregunta eliminada')).toBeVisible()
  await expect(admin.getByText(pregunta)).toHaveCount(0)
  await page.getByRole('region', { name: 'Preguntas de Rúbricas' }).getByRole('button', { name: 'Actualizar' }).click()
  await expect(page.getByText(respuesta)).toBeVisible()
  await expect(page.getByText(pregunta)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Publicar respuesta' })).toBeDisabled()
})
