import { cuentaReal, cuentas } from '../../ayud/datos'
import { expect, test } from '../../ayud/prueba'
import { registrarEfectivo } from '../../ayud/registroEfectivo'
import { apiReal } from '../../ayud/rutas'
import { entrar } from '../../ayud/sesion'

test('HU-48: crear promociones, descontar una orden y activar los dos cursos del paquete', async ({ page, request, context }) => {
  test.setTimeout(90000)
  const acceso = await request.post(apiReal + '/auth/login', { data: cuentaReal })
  const headers = { Authorization: 'Bearer ' + (await acceso.json()).token }
  const docentes = await (await request.get(apiReal + '/cursos/instructores', { headers })).json()
  const marca = Date.now()
  const nombre = 'Especial ' + marca
  const codigo = 'PROMO' + marca
  const titulos = ['Arte ' + marca, 'Música ' + marca]
  const ids: string[] = []
  for (const titulo of titulos) {
    const alta = await request.post(apiReal + '/cursos', { headers, data: {
      titulo, instructorId: docentes[0].id, horasLectivas: 8, modalidad: 'PRESENCIAL', costo: 100,
      modalidadCobro: 'PREVIO', plazoPagoMinutos: 60, cupos: 5, tipoCertificado: 'PARTICIPACION',
      modulos: [{ titulo: 'Material incluido' }],
    } })
    expect(alta.status()).toBe(201)
    const { id } = await alta.json()
    ids.push(id)
    expect((await request.post(apiReal + '/cursos/' + id + '/publicar', { headers })).ok()).toBeTruthy()
  }
  await entrar(page, cuentaReal)
  await page.goto('/cursos')
  await page.getByText('Cupones y paquetes', { exact: true }).click()
  await page.getByLabel('Código del cupón').fill(codigo)
  await page.getByLabel('Descuento (S/)').fill('10.50')
  await page.getByLabel('Usos disponibles').fill('1')
  await page.getByLabel('Válido hasta').fill('2099-12-31')
  await page.getByRole('button', { name: 'Crear cupón' }).click()
  await expect(page.getByText(codigo, { exact: true })).toBeVisible()
  await page.getByLabel('Nombre del paquete').fill(nombre)
  await page.getByLabel('Precio del paquete (S/)').fill('150')
  for (const titulo of titulos) await page.getByRole('checkbox', { name: new RegExp(titulo) }).check()
  await page.getByRole('button', { name: 'Crear paquete' }).click()
  await expect(page.getByText(nombre, { exact: true })).toBeVisible()

  const alumno = await context.newPage()
  await alumno.setViewportSize({ width: 360, height: 800 })
  await entrar(alumno, cuentas.part)
  await alumno.goto('/catalogo')
  const compra = alumno.waitForResponse(r => r.url().endsWith('/comprar'))
  await alumno.getByRole('article').filter({ hasText: nombre }).getByRole('button', { name: 'Comprar paquete' }).click()
  const { pagoId } = await (await compra).json()
  const resumen = alumno.getByRole('region', { name: 'Resumen del pago' })
  await expect(resumen).toContainText('S/ 150.00')
  await alumno.getByLabel('Cupón de descuento').fill('NO-EXISTE')
  await alumno.getByRole('button', { name: 'Aplicar cupón' }).click()
  await expect(resumen).toContainText('El cupón no existe')
  await expect(resumen).toContainText('S/ 150.00')
  await alumno.getByLabel('Cupón de descuento').fill(codigo)
  await alumno.getByRole('button', { name: 'Aplicar cupón' }).click()
  await expect(resumen).toContainText('S/ 139.50')
  await alumno.reload()
  await expect(resumen).toContainText('S/ 139.50')
  expect(await alumno.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await registrarEfectivo(page, pagoId)
  for (const id of ids) {
    await alumno.goto('/cursos/' + id)
    await expect(alumno.getByRole('heading', { name: 'Módulo 1 · Material incluido' })).toBeVisible()
  }
})
