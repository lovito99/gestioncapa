import type { DatosAcademicos } from '@/lib/academico'

/** HU-59: datos académicos de la demostración, por id de usuario. */
export const academicoPorUsuario = new Map<string, DatosAcademicos>([
  ['p-1', { gradoAcademico: 'LICENCIATURA', especialidad: 'Educación primaria', tieneTitulo: true, numeroTitulo: '012345-P' }],
  ['p-2', { gradoAcademico: 'BACHILLER', especialidad: 'Matemática', tieneTitulo: false }],
  ['p-3', { gradoAcademico: 'MAESTRIA', especialidad: 'Comunicación', tieneTitulo: true, numeroTitulo: '023456-P' }],
])
