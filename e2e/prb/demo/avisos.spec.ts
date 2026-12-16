import { expect, test } from '../../ayud/prueba'
import { cuentas } from '../../ayud/datos'
import { flujoInscripcionCurso } from '../../ayud/inscripcionCurso'

test('HU-31: el aviso de reserva abre el pago del curso en demo', async ({ page }) => {
  test.setTimeout(60000)
  await flujoInscripcionCurso(page, cuentas.admin)
  const destino = await page.getByRole('link', { name: 'Ir a pagar', exact: true }).getAttribute('href')
  const campana = page.getByRole('button', { name: /^Notificaciones/ })
  await campana.click()
  const panel = page.getByRole('dialog', { name: 'Notificaciones' })
  await panel.getByRole('button', { name: /Inscripción pendiente de pago.*Sin leer/ }).click()
  await expect(page).toHaveURL(destino!)
  await expect(panel).toBeHidden()
  await expect(campana).toHaveAccessibleName('Notificaciones, 0 sin leer')
})
