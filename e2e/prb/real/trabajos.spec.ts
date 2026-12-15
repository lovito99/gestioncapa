import { PDFDocument } from 'pdf-lib'
import { expect, test } from '../../ayud/prueba'
import { cuentaReal, cuentas } from '../../ayud/datos'
import { apiReal } from '../../ayud/rutas'
import { entrar } from '../../ayud/sesion'
import { confirmarInscripcion } from '../../ayud/cobroInscripcion'

test('HU-45: el colegiado entrega el PDF y consulta el comentario del instructor', async ({ request, page, context }) => {
  test.setTimeout(90000)
  const login = await request.post(apiReal + '/auth/login', { data: cuentaReal })
  const headers = { Authorization: 'Bearer ' + (await login.json()).token }
  const instructores = await (await request.get(apiReal + '/cursos/instructores', { headers })).json() as { id: string; nombre: string }[]
  const instructorId = instructores.find(persona => persona.nombre === 'Carlos Mendoza Ríos')!.id
  const alta = await request.post(apiReal + '/cursos', { headers, data: {
    titulo: 'Trabajo final HU45 ' + Date.now(), instructorId, horasLectivas: 10, modalidad: 'PRESENCIAL',
    costo: 0, modalidadCobro: 'GRATUITO', cupos: 10, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Proyecto' }],
  } })
  expect(alta.status()).toBe(201)
  const id = (await alta.json()).id as string
  const ficha = '/cursos/' + id
  expect((await request.post(apiReal + ficha + '/publicar', { headers })).ok()).toBeTruthy()
  await entrar(page, cuentas.instr)
  await page.goto('/instructor' + ficha + '/requisitos')
  await page.getByLabel('Trabajo final obligatorio').check()
  await page.getByLabel(/Plazo de entrega/).fill('2035-08-12T18:30')
  await page.getByLabel('Nota mínima del trabajo').fill('13')
  await page.getByRole('button', { name: 'Guardar requisitos' }).click()
  await expect(page.getByText('Requisitos guardados.')).toBeVisible()
  const titular = await context.newPage()
  await titular.setViewportSize({ width: 360, height: 800 })
  await entrar(titular, cuentas.part)
  await titular.goto(ficha)
  await confirmarInscripcion(titular, false)
  const trabajo = titular.getByRole('region', { name: 'Trabajo final' })
  await expect(trabajo).toContainText('18:30')
  await expect(trabajo).toContainText('13/20')
  const subir = trabajo.getByLabel('Archivo del trabajo')
  const entregar = trabajo.getByRole('button', { name: 'Entregar trabajo' })
  await subir.setInputFiles({ name: 'tarea.txt', mimeType: 'text/plain', buffer: Buffer.from('texto') })
  await entregar.click()
  await expect(trabajo.getByRole('alert')).toContainText('PDF válido')
  await subir.setInputFiles({ name: 'grande.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5242881) })
  await entregar.click()
  await expect(trabajo.getByRole('alert')).toContainText('5 MB')
  const pdf = await PDFDocument.create()
  pdf.addPage().drawText('Trabajo final')
  await subir.setInputFiles({ name: 'entrega.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) })
  await entregar.click()
  await expect(trabajo.getByRole('status')).toContainText('Entregado')
  expect(await titular.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.goto(ficha)
  const revision = page.getByRole('region', { name: 'Trabajo final' })
  const descarga = page.waitForEvent('download')
  await revision.getByRole('button', { name: 'Descargar PDF' }).click()
  expect((await descarga).suggestedFilename()).toBe('trabajo.pdf')
  await revision.getByLabel('Nota sobre 20').fill('17.5')
  await revision.getByLabel('Comentario para el colegiado').fill('Buena aplicación de los conceptos.')
  await revision.getByRole('button', { name: 'Guardar calificación' }).click()
  await expect(revision.getByRole('status')).toContainText('Calificado')
  await titular.reload()
  await expect(trabajo).toContainText('17.5/20')
  await expect(trabajo).toContainText('Buena aplicación de los conceptos.')
  await expect(entregar).toHaveCount(0)
})
