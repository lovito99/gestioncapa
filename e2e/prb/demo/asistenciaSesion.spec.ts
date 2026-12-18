import { cuentas } from '../../ayud/datos'
import { expect, test } from '../../ayud/prueba'
import { entrar } from '../../ayud/sesion'

test('HU-62: el instructor justifica una marca y confirma una presencia manual sin conexión', async ({ page }) => {
  await entrar(page, cuentas.instr)
  await page.goto('/instructor/clases/c-1/asistencia')
  const maria = page.getByRole('row').filter({ hasText: 'María Fernanda' })
  await expect(maria).toContainText('Presente')
  await maria.getByRole('button', { name: /Cambiar la asistencia/ }).click()
  const dialogo = page.getByRole('alertdialog')
  await dialogo.getByText('Justificada', { exact: true }).click()
  await dialogo.getByLabel('Justificación posterior').check()
  const guardar = dialogo.getByRole('button', { name: 'Guardar cambio' })
  await expect(guardar).toBeDisabled()
  await dialogo.getByLabel('Motivo (obligatorio)').fill('Permiso por viaje')
  await guardar.click()
  await expect(maria).toContainText('Corregida')
  await maria.getByRole('button', { name: /Historial/ }).click()
  await expect(dialogo).toContainText('Permiso por viaje')
  await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).last().click()

  await page.getByRole('group', { name: 'Registro de asistencia' }).getByText('Manual', { exact: true }).click()
  const rosa = page.getByRole('row').filter({ hasText: 'Rosa Elena' })
  await rosa.getByText('Presente', { exact: true }).click()
  await dialogo.getByRole('button', { name: 'Sí, marcar Presente' }).click()
  await page.getByRole('button', { name: 'Guardar asistencia' }).click()
  await expect(rosa).toContainText('Presente sin QR ni conexión')
  await expect(maria.getByRole('radio', { name: 'Justificada' })).toBeChecked()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
})
