import { describe, expect, it } from 'vitest'
import { esquemaAcademico, sinNumeroSobrante, textoGrado } from './academico'
import { esquemaFormularioRegistro, esquemaRegistroSimulado } from './registro'

const base = {
  dni: '45871234', nombres: 'Rosa', apellidos: 'Ccahuana', email: 'rosa@correo.com', celular: '984123456', password: 'abcdefgh',
  aceptaPrivacidad: true, aceptaTerminos: true, revisionLegal: '57c54000-0000-4000-8000-000000000001',
} as const
const academico = { gradoAcademico: 'BACHILLER', especialidad: 'Comunicación', tieneTitulo: false }

describe('HU-59: datos académicos', () => {
  it('exige grado y especialidad', () => {
    const resultado = esquemaAcademico.safeParse({ gradoAcademico: '', especialidad: ' ', tieneTitulo: false })
    expect(resultado.error?.issues.map(i => i.path[0]).sort()).toEqual(['especialidad', 'gradoAcademico'])
  })

  it('pide el número solo a quien tiene título', () => {
    expect(esquemaAcademico.safeParse(academico).success).toBe(true)
    expect(esquemaAcademico.safeParse({ ...academico, tieneTitulo: true }).error?.issues[0]?.path).toEqual(['numeroTitulo'])
    expect(sinNumeroSobrante({ ...academico, numeroTitulo: '012345-P' })).toEqual(academico)
    expect(textoGrado('MAESTRIA')).toBe('Magíster')
  })

  it('el registro los pide solo cuando la historia está disponible', () => {
    expect(esquemaFormularioRegistro({ academico: false }).safeParse(base).success).toBe(true)
    expect(esquemaFormularioRegistro({ academico: true }).safeParse(base).success).toBe(false)
    expect(esquemaFormularioRegistro({ academico: true }).safeParse({ ...base, ...academico }).success).toBe(true)
    expect(esquemaFormularioRegistro({ academico: true, google: true }).safeParse({ ...base, ...academico, password: '' }).success).toBe(true)
    expect(esquemaRegistroSimulado.safeParse(base).success).toBe(true)
  })
})
