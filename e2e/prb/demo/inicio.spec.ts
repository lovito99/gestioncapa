import { expect, test } from '../../ayud/prueba'
import { cuentas } from '../../ayud/datos'
import { completarAcceso } from '../../ayud/sesion'

test('HU-12: el agremiado ve su resumen y puede abrir sus certificados', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-25T15:00:00Z'))
  await page.goto('/login')
  await completarAcceso(page, cuentas.part)
  await expect(page).toHaveURL('/inicio')
  await expect(page.getByRole('region', { name: 'Cursos en curso' })).toContainText('Didáctica y evaluación')
  await expect(page.getByRole('region', { name: 'Próximas sesiones' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pagos pendientes' })).toBeVisible()
  const certificados = page.getByRole('region', { name: 'Certificados nuevos' })
  await expect(certificados).toContainText('Seguridad y primeros auxilios')
  await certificados.getByRole('link', { name: 'Ver mis certificados', exact: true }).click()
  await expect(page).toHaveURL('/participante/certificados')
  await page.getByRole('link', { name: 'Inicio', exact: true }).click()
  await expect(page).toHaveURL('/inicio')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('HU-12: el instructor ve sus sesiones del día y sus inscritos', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-13T02:00:00Z'))
  await page.goto('/login')
  await completarAcceso(page, cuentas.instr)
  await expect(page).toHaveURL('/inicio')
  const sesiones = page.getByRole('region', { name: 'Sesiones de hoy' })
  await expect(sesiones).toContainText('Seguridad y salud en el trabajo')
  await expect(sesiones).toContainText('6 inscritos')
  await expect(sesiones).toContainText('María Fernanda Quispe Ramos')
  await expect(sesiones).not.toContainText('Atención a la diversidad')
  await sesiones.getByRole('link', { name: 'Ver asistencia de Seguridad y salud en el trabajo' }).click()
  await expect(page).toHaveURL('/instructor/clases/c-1/asistencia')
})

test('HU-12: el administrador ve el resumen del CPPP y conserva el acceso técnico', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-12T14:00:00Z'))
  await page.goto('/login')
  await completarAcceso(page, cuentas.admin)
  await expect(page).toHaveURL('/inicio')
  await expect(page.getByRole('region', { name: 'Cursos activos' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Inscripciones de hoy' })).toContainText('2 inscripciones')
  await expect(page.getByRole('region', { name: 'Pagos por verificar' })).toContainText('Evaluación formativa')
  await expect(page.getByRole('region', { name: 'Próximas sesiones' })).toContainText('Seguridad y salud en el trabajo')
  await page.getByRole('link', { name: 'Estado del sistema', exact: true }).click()
  await expect(page).toHaveURL('/admin')
  await expect(page.getByRole('heading', { name: 'Estado del sistema' })).toBeVisible()
})
