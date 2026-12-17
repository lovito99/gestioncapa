// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { cursos } from '@/servicios/cursos'
import { CompartirCurso } from './CompartirCurso'

const curso = { id: '42', titulo: 'Título anterior', categoria: 'General', fechaInicio: null, costo: 0 }
const titulo = 'Didáctica & evaluación: C++ / 100% #1?'
const url = 'https://catalogo.example.org/c/42'
const enlace = {
  url, enlaceCorto: 'catalogo.example.org/c/42',
  vistaPrevia: { titulo, descripcion: 'Estrategias para el aula.', categoria: 'Educación', imagen: null },
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function montar() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const raiz = createRoot(document.createElement('div'))
  const mostrar = (abierto: boolean) => act(() => raiz.render(
    <QueryClientProvider client={cliente}>
      <CompartirCurso curso={curso} abierto={abierto} onCerrar={() => {}} />
    </QueryClientProvider>,
  ))
  await mostrar(true)
  await vi.waitFor(async () => {
    await act(async () => {})
    expect(document.querySelector('a[href^="mailto:"]')).toBeTruthy()
  })
  return { mostrar, desmontar: () => act(() => raiz.unmount()) }
}

it('HU-58: usa el título publicado y la misma URL corta en Facebook, correo y WhatsApp', async () => {
  vi.spyOn(cursos, 'enlaceCompartir').mockResolvedValue(enlace)
  const vista = await montar()
  try {
    const destino = (inicio: string) => new URL(document.querySelector<HTMLAnchorElement>(`a[href^="${inicio}"]`)!.href)
    expect(document.body.textContent).toContain(titulo)
    expect(document.body.textContent).toContain(enlace.vistaPrevia.descripcion)
    expect(destino('https://www.facebook.com').searchParams.get('u')).toBe(url)
    const correo = destino('mailto:')
    expect(correo.pathname).toBe('')
    expect([...correo.searchParams.keys()]).toEqual(['subject', 'body'])
    expect(correo.searchParams.get('subject')).toBe(titulo)
    expect(correo.searchParams.get('body')).toBe(`${titulo}\r\n${url}`)
    const mensaje = destino('https://wa.me').searchParams.get('text')
    expect(mensaje).toContain(titulo)
    expect(mensaje).toContain(url)
  } finally { await vista.desmontar() }
})

it('HU-58: no reutiliza el enlace de un curso que dejó de estar publicado', async () => {
  vi.spyOn(cursos, 'enlaceCompartir').mockResolvedValueOnce(enlace).mockRejectedValueOnce(new Error('Curso cerrado'))
  const vista = await montar()
  try {
    await vista.mostrar(false)
    await vista.mostrar(true)
    await vi.waitFor(async () => {
      await act(async () => {})
      expect(document.querySelector('[role="alert"]')).toBeTruthy()
    })
    expect(document.querySelector('[role="dialog"] a')).toBeNull()
  } finally { await vista.desmontar() }
})
