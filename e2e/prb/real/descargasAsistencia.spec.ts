import type { Page } from '@playwright/test'
import { claseNueva, cuentaReal, cuentas } from '../../ayud/datos'
import { expect, test } from '../../ayud/prueba'
import { entrar } from '../../ayud/sesion'

async function descargar(page: Page, menu: string, opcion: string, archivo: string) {
  await page.getByText(menu, { exact: true }).click()
  const boton = page.getByRole('button', { name: opcion, exact: true })
  await expect(boton).toBeVisible()
  expect(await boton.evaluate(elemento => {
    const rect = elemento.getBoundingClientRect()
    return rect.left >= 0 && rect.right <= innerWidth
  })).toBe(true)
  const pendiente = page.waitForEvent('download')
  await boton.click()
  const descarga = await pendiente
  expect(descarga.suggestedFilename()).toBe(archivo)
  expect(await descarga.failure()).toBeNull()
}

for (const { cuenta, perfil, ancho } of [
  { cuenta: cuentas.instr, perfil: 'instructor', ancho: 360 },
  { cuenta: cuentaReal, perfil: 'admin', ancho: 1280 },
]) {
  test.describe(`HU-63: ${perfil} a ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 800 }, isMobile: ancho === 360, hasTouch: ancho === 360 })

    test('descarga planilla y asistencia de sesión en ambos formatos', async ({ page }) => {
      test.setTimeout(60000)
      await entrar(page, cuenta)
      await page.goto('/cursos')
      const ficha = page.waitForResponse(respuesta => /\/api\/cursos\/\d+$/.test(respuesta.url()))
      await page.getByRole('link', { name: claseNueva.curso, exact: true }).click()
      const curso = await (await ficha).json() as { id: string; sesiones: { id: string; nombre: string }[] }
      const sesion = curso.sesiones.find(s => s.nombre.startsWith('Demo · Sesión 1'))!
      await descargar(page, 'Descargar planilla', 'Planilla en Excel (.xlsx)', `planilla-${curso.id}.xlsx`)
      await descargar(page, 'Descargar planilla', 'Planilla en PDF', `planilla-${curso.id}.pdf`)
      await page.goto(`/${perfil}/clases/${sesion.id}/asistencia`)
      await descargar(page, 'Descargar', 'Asistencia en Excel (.xlsx)', `asistencia-${sesion.id}.xlsx`)
      await descargar(page, 'Descargar', 'Asistencia en PDF', `asistencia-${sesion.id}.pdf`)
    })
  })
}
