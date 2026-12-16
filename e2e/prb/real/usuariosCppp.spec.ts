import { expect, test } from '../../ayud/prueba'
import { irPorMenu } from '../../ayud/menu'
import { entrar } from '../../ayud/sesion'
import { cuentaReal } from '../../ayud/datos'
import { buscarColegiado, flujoUsuarios } from '../../ayud/usuarios'
test.use({viewport:{width:360,height:800}})
test('HU-35: administrador gestiona cuentas y roles con API real',async ({page}) => {await flujoUsuarios(page,cuentaReal)})

test('HU-27: el administrador busca por nombre, correo y DNI, edita y limpia los filtros', async ({ page }) => {
  await buscarColegiado(page, cuentaReal, '00001234')
})

test('HU-27: si la última coincidencia cambia de nombre se vuelve a una página válida', async ({ page }) => {
  await entrar(page, cuentaReal)
  // El navegador controla estas respuestas para no crear ni modificar cuentas en la base de E2E.
  const personas = Array.from({ length: 21 }, (valor, indice) => ({
    id: String(indice + 1), nombre: 'Taller ' + (indice + 1), email: 'persona' + indice + '@prueba.local',
    rol: 'agremiado', activo: true, dniParcial: null, habilitacion: 'SIN_DNI',
  }))
  await page.route('**/api/usuarios?*', async ruta => {
    const filtros = new URL(ruta.request().url()).searchParams
    const pagina = Number(filtros.get('pagina'))
    const tamanoPagina = Number(filtros.get('tamanoPagina'))
    const filas = personas.filter(p => p.nombre.includes(filtros.get('buscar') ?? ''))
    const items = filas.slice((pagina - 1) * tamanoPagina, pagina * tamanoPagina)
    await ruta.fulfill({ json: { items, pagina, tamanoPagina, total: filas.length } })
  })
  await page.route('**/api/usuarios/21', async ruta => {
    const persona = personas[20]!
    persona.nombre = ruta.request().postDataJSON().nombre
    await ruta.fulfill({ json: persona })
  })
  await irPorMenu(page, 'Usuarios')
  const buscar = page.getByRole('searchbox', { name: 'Buscar' })
  await buscar.fill('Taller')
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByText('Página 2 de 2')).toBeVisible()
  await page.getByRole('button', { name: 'Editar Taller 21' }).click()
  await page.getByLabel('Nombres y apellidos').fill('Renombrado')
  await page.getByLabel('Motivo del cambio').fill('Corrección de nombre')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Página 1 de 1')).toBeVisible()
  await expect(buscar).toHaveValue('Taller')
  await expect(page.getByRole('button', { name: /^Editar Taller / })).toHaveCount(20)
})
