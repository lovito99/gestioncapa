import { randomUUID } from 'node:crypto'
import { test, expect } from '../../ayud/prueba'
import { cuentaReal } from '../../ayud/datos'

for (const rol of ['agremiado', 'instructor'] as const) {
  test(`HU-57: cuenta ${rol} sin historial acepta antes de usar privados y conserva primera fecha`, async ({ page, request }) => {
    const loginAdmin = await request.post('/api/auth/login', { data: { email: cuentaReal.email, password: cuentaReal.password } })
    expect(loginAdmin.status()).toBe(200)
    const headers = { Authorization: `Bearer ${(await loginAdmin.json()).token}` }
    const cuenta = { nombre: 'Fixture HU-57', email: `hu57-${randomUUID()}@prueba.local`, password: 'ClavePrueba123!', rol, activo: true, motivo: 'Fixture E2E de consentimiento' }
    const creada = await request.post('/api/usuarios', { headers, data: cuenta })
    expect(creada.status()).toBe(201)
    const usuario = await creada.json()
    try {
      await page.goto('/login')
      await page.getByLabel('Correo electrónico', { exact: true }).fill(cuenta.email)
      await page.getByLabel('Contraseña', { exact: true }).fill(cuenta.password)
      const acceso = page.waitForResponse(r => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
      const token = (await (await acceso).json()).token
      await expect(page).toHaveURL('/aceptar-condiciones')
      await expect(page.getByRole('checkbox', { name: /He leído y acepto los términos/ })).not.toBeChecked()
      await page.getByRole('button', { name: 'Aceptar y continuar' }).click()
      await expect(page.getByText('Marca ambas decisiones después de leer los textos para continuar.')).toBeVisible()
      await page.getByRole('checkbox', { name: /He leído y acepto los términos/ }).check()
      await page.getByRole('checkbox', { name: /He leído y consiento el tratamiento/ }).check()
      const aceptacion = page.waitForResponse(r => r.url().endsWith('/api/auth/consentimientos'))
      await page.getByRole('button', { name: 'Aceptar y continuar' }).click()
      const primera = await (await aceptacion).json()
      await expect(page).not.toHaveURL('/aceptar-condiciones')
      const repetida = await request.post('/api/auth/consentimientos', { headers: { Authorization: `Bearer ${token}` },
        data: { revisionLegal: primera.revisionLegal, aceptaTerminos: true, aceptaPrivacidad: true } })
      expect(await repetida.json()).toEqual(primera)
    } finally {
      await request.put(`/api/usuarios/${usuario.id}`, { headers,
        data: { nombre: cuenta.nombre, email: cuenta.email, rol, activo: false, motivo: 'Fin del fixture HU-57' } })
    }
  })
}

for (const ancho of [320, 768, 1024, 1440]) {
  test(`HU-57: lectura pública accesible a ${ancho}px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 })
    await page.goto('/terminos')
    await expect(page.getByRole('heading', { name: 'Términos y condiciones', exact: true })).toBeVisible()
    await expect(page.getByText(/Versión e2e-1/)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.keyboard.press('Tab')
    await expect(page.locator(':focus')).toBeVisible()
    await page.getByRole('navigation', { name: 'Documentos legales' }).first().getByRole('link', { name: 'Tratamiento de datos personales' }).click()
    await expect(page.getByRole('heading', { name: 'Información de datos personales', exact: true })).toBeVisible()
  })
}
