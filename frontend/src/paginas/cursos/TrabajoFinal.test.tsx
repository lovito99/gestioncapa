import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { TrabajoFinal } from './TrabajoFinal'

const entrega = { usuarioId: '3', nombre: 'María', estado: 'ENTREGADO', entregadoEn: '2030-01-10T18:00:00Z', nota: null, comentario: null }

function mostrar(entregas: object[], docente = false, vencido = false) {
  const cache = new QueryClient()
  const usuarioId = docente ? '1' : '3'
  cache.setQueryData(['trabajos', '9', usuarioId], {
    trabajo: { plazo: '2030-01-11T02:00:00Z', notaMinima: 14, vencido }, entregas,
  })
  return renderToStaticMarkup(<QueryClientProvider client={cache}>
    <TrabajoFinal cursoId="9" usuarioId={usuarioId} docente={docente} cerrado={false} />
  </QueryClientProvider>)
}

it('HU-45: solo permite entregar dentro del plazo y muestra la hora de Lima', () => {
  const pendiente = mostrar([])
  expect(pendiente).toContain('21:00')
  expect(pendiente).toContain('Entregar trabajo')
  expect(mostrar([], false, true)).not.toContain('Entregar trabajo')
  expect(mostrar([entrega])).toContain('Entregado')
  expect(mostrar([entrega])).not.toContain('Entregar trabajo')
})

it('HU-45: separa la calificación del instructor de la devolución al titular', () => {
  expect(mostrar([entrega], true, true)).toContain('Guardar calificación')
  expect(mostrar([entrega])).not.toContain('Guardar calificación')
  const resultado = mostrar([{ ...entrega, estado: 'CALIFICADO', nota: 0, comentario: 'Faltan evidencias.' }])
  expect(resultado).toContain('Calificado')
  expect(resultado).toContain('0/20')
  expect(resultado).toContain('Faltan evidencias.')
})
