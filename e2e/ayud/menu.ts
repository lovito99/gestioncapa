import type { Page } from '@playwright/test'

/** El menú del rol: barra lateral en escritorio; en celular vive en el cajón del botón ☰. */
export async function abrirMenu(page: Page) {
  const menu = page.getByRole('navigation', { name: 'Navegación principal' })
  const boton = page.getByRole('button', { name: 'Abrir menú' })
  await boton.or(menu).filter({ visible: true }).first().waitFor()
  if (!(await menu.isVisible()) && await boton.isVisible()) await boton.click()
  return menu
}

export async function irPorMenu(page: Page, nombre: string, opciones?: { timeout?: number }) {
  const menu = await abrirMenu(page)
  await menu.getByRole('link', { name: nombre, exact: true }).click(opciones)
}
