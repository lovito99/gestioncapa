import { test, expect } from '../../ayud/prueba'
import { cuentas } from '../../ayud/datos'
import { irPorMenu } from '../../ayud/menu'
import { entrar } from '../../ayud/sesion'

test('HU-57: la sesión abierta de demo renueva después de publicar sin aceptar por navegar', async ({ page }) => {
  await entrar(page, cuentas.part)
  await page.evaluate(async () => {
    const ruta = '/src/mocks/legal.ts'
    const modulo = await import(/* @vite-ignore */ ruta)
    const actual = await (await fetch('/api/legal/vigente')).json()
    modulo.publicarLegalDemo({ ...actual, revision: crypto.randomUUID(), terminos: { ...actual.terminos, version: 'demo-nueva', contenido: 'Otra versión sintética de demostración.' } })
  })
  await irPorMenu(page, 'Catálogo')
  await expect(page).toHaveURL('/aceptar-condiciones')
  const [lectura] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Leer términos y condiciones', exact: true }).click(),
  ])
  await expect(lectura.getByRole('heading', { name: 'Términos y condiciones', exact: true })).toBeVisible()
  await lectura.close()
  await expect(page.getByRole('checkbox', { name: /He leído y acepto los términos/ })).not.toBeChecked()
  await page.getByRole('checkbox', { name: /He leído y acepto los términos/ }).check()
  await page.getByRole('checkbox', { name: /He leído y consiento el tratamiento/ }).check()
  await page.getByRole('button', { name: 'Aceptar y continuar' }).click()
  await expect(page).not.toHaveURL('/aceptar-condiciones')
})
