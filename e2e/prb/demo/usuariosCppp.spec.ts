import { test } from '../../ayud/prueba'
import { cuentas } from '../../ayud/datos'
import { buscarColegiado, flujoUsuarios } from '../../ayud/usuarios'
test.use({viewport:{width:360,height:800}})
test('HU-35: administrador gestiona cuentas y roles en demo',async ({page}) => {await flujoUsuarios(page,cuentas.admin)})

test('HU-27: el administrador busca por nombre, correo y DNI, edita y limpia los filtros', async ({ page }) => {
  await buscarColegiado(page, cuentas.admin, '41234567')
})
