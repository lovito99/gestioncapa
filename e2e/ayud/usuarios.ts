import { expect, type Page } from '@playwright/test'
import { irPorMenu } from './menu'
import { entrar } from './sesion'
export async function flujoUsuarios(page: Page, cuenta: Parameters<typeof entrar>[1]) {
  await entrar(page,cuenta)
  await irPorMenu(page, 'Usuarios')
  const marca=`Docente ${Date.now()}`
  await page.getByRole('button',{name:'Nuevo usuario',exact:true}).click()
  await page.getByLabel('Nombres',{exact:true}).fill(marca.split(' ')[0]!)
  await page.getByLabel('Apellidos',{exact:true}).fill(marca.split(' ').slice(1).join(' ')||'Prueba')
  await page.getByLabel('Correo electrónico',{exact:true}).fill(`docente${Date.now()}@prueba.local`)
  await page.getByLabel(/^Contraseña (inicial|temporal)/).fill('Prueba123')
  await page.getByLabel('Rol',{exact:true}).selectOption('agremiado')
  await page.getByLabel('Motivo del cambio').fill('Alta de docente para capacitación')
  await page.getByRole('button',{name:'Crear usuario',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Nuevo usuario',exact:true})).toHaveCount(0)
  await page.getByRole('searchbox',{name:'Buscar'}).fill(marca)
  const fila=page.getByRole('listitem').filter({hasText:marca})
  await expect(fila).toContainText(/Agremiado\s*Activo/)
  await fila.getByRole('button',{name:`Editar ${marca}`,exact:true}).click()
  await page.getByLabel('Rol',{exact:true}).selectOption('instructor')
  await page.getByLabel('Estado',{exact:true}).selectOption('no')
  await page.getByLabel('Motivo del cambio').fill('Cambio de funciones y desactivación de prueba')
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Editar usuario',exact:true})).toHaveCount(0)
  await expect(fila).toContainText(/Instructor\s*Desactivado/)
  await fila.getByRole('button',{name:`Activar ${marca}`,exact:true}).click()
  const dialogo=page.getByRole('alertdialog')
  await dialogo.getByLabel('Motivo').fill('Reactivación de prueba')
  await dialogo.getByRole('button',{name:'Activar',exact:true}).click()
  await expect(fila).toContainText(/Instructor\s*Activo/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth)).toBe(true)
}
