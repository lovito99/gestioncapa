import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esquemaRegistro } from '../src/dto/auth/authDto.js';
import { esquemaAltaGoogle } from '../src/dto/auth/authGoogleDto.js';

const persona = { dni: '00005902', nombres: 'Ana', apellidos: 'Prueba', celular: '987654321',
  aceptaTerminos: true, aceptaPrivacidad: true, revisionLegal: '57c54000-0000-4000-8000-000000000001' };
const formacion = { gradoAcademico: 'BACHILLER', especialidad: 'Educación', tieneTitulo: false };
for (const [nombre, esquema, acceso] of [
  ['local', esquemaRegistro, { email: 'prueba@prueba.local', password: 'abcdefgh' }],
  ['Google', esquemaAltaGoogle, { intento: 'a'.repeat(43) }],
] as const) {
  test(`HU-59: registro ${nombre} valida el bloque completo y conserva el alta anterior`, () => {
    const alta = { ...persona, ...acceso };
    assert.ok(esquema.safeParse(alta).success);
    const entrada = { ...alta, ...formacion };
    assert.ok(esquema.safeParse(entrada).success);
    assert.ok(esquema.safeParse({ ...entrada, tieneTitulo: true, numeroTitulo: '001-A' }).success);
    for (const cambio of [{ gradoAcademico: 'OTRO' }, { gradoAcademico: undefined }, { especialidad: '  ' },
      { especialidad: 'a'.repeat(101) }, { tieneTitulo: undefined }, { tieneTitulo: 'false' }, { numeroTitulo: '001' },
      { tieneTitulo: true }, { tieneTitulo: true, numeroTitulo: ' ' }, { tieneTitulo: true, numeroTitulo: '0'.repeat(31) }]) {
      assert.equal(esquema.safeParse({ ...entrada, ...cambio }).success, false, JSON.stringify(cambio));
    }
  });
}
