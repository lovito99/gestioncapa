import { expect, it } from 'vitest'
import { destinoAviso, type Aviso } from './avisos'

const destinos: [Aviso['tipo'], string][] = [
  ['grabacion', '/cursos/25/grabaciones'],
  ['inscripcion', '/cursos/25'],
  ['reserva', '/cursos/25/pagar'],
  ['pago', '/cursos/25/pagar'],
  ['rechazo', '/cursos/25/pagar'],
  ['conciliacion', '/cursos/25'],
  ['inscripcionClase', '/participante/clases/81'],
  ['sesionModificada', '/participante/clases/81'],
  ['sesionCancelada', '/participante/clases/81'],
  ['certificado', '/participante/certificados'],
  ['correccion', '/participante/certificados'],
  ['anulacion', '/historial'],
]

it.each(destinos)('HU-31: %s abre la pantalla correspondiente', (tipo, destino) => {
  expect(destinoAviso({ id: '1', nombre: 'Taller', tipo, cursoId: '25', claseId: '81', creadoEn: '2026-12-01T14:00:00Z', leidoEn: null })).toBe(destino)
})
