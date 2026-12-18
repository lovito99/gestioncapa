// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, onTestFinished, vi } from 'vitest'
import { asistenciaSesion, type AsistenciaSesion } from '@/servicios/asistenciaSesion'
import { AsistenciaSesionPagina } from './AsistenciaSesionPagina'
import { ReporteSesiones } from './ReporteSesiones'

vi.mock('@/auth/useAuth', () => ({ useAuth: () => ({ usuario: { rol: 'ADMIN' } }) }))

const inicial: AsistenciaSesion = {
  modo: 'AUTOMATICA', requiereMotivo: false, motivoBloqueo: null, puedeEditar: true,
  registros: ['Ana', 'Luis', 'Rosa'].map((nombre, indice) => ({
    participante: { id: String(indice + 1), nombre }, estado: 'AUSENTE', conexion: null, medio: null,
    registrado: false, tieneEvidencia: false, sinEvidencia: false, corregida: false,
  })),
}

async function mostrar(pantalla: ReactNode, clave: string[], datos: unknown) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const cache = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  cache.setQueryData(clave, datos)
  const raiz = createRoot(document.body.appendChild(document.createElement('div')))
  onTestFinished(() => {
    act(() => raiz.unmount())
    cache.clear()
    document.body.replaceChildren()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  await act(async () => raiz.render(<QueryClientProvider client={cache}><MemoryRouter>{pantalla}</MemoryRouter></QueryClientProvider>))
}

const boton = (texto: string) => [...document.querySelectorAll('button')].find(b => b.textContent === texto)!
const pulsar = (selector: string) => act(() => document.querySelector<HTMLElement>(selector)!.click())
const guardarDialogo = () => act(() => document.querySelector('form')!.requestSubmit())

it('HU-62 requiere motivo en la ventana y confirmación para corregir a presente sin evidencia', async () => {
  const guardar = vi.spyOn(asistenciaSesion, 'corregir').mockResolvedValue(inicial)
  await mostrar(<AsistenciaSesionPagina />, ['clases', '', 'asistenciaSesion'], inicial)
  pulsar('button[aria-label="Cambiar la asistencia de Ana"]')
  pulsar('input[value="PRESENTE"]')
  expect(boton('Guardar cambio').disabled).toBe(true)
  act(() => {
    const motivo = document.querySelector('textarea')!
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(motivo, 'En aula')
    motivo.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(boton('Guardar cambio').disabled).toBe(true)
  pulsar('input[type="checkbox"]')
  expect(boton('Guardar cambio').disabled).toBe(false)
  await act(async () => { document.querySelector('form')!.requestSubmit() })
  expect(guardar).toHaveBeenCalledWith('', '1', { estado: 'PRESENTE', motivo: 'En aula', confirmarSinEvidencia: true })
})

it('HU-62 guarda la primera ausencia explícita, la presencia confirmada y el tipo de justificación', async () => {
  const manual = { ...inicial, modo: 'MANUAL' as const }
  const guardar = vi.spyOn(asistenciaSesion, 'guardarManual').mockResolvedValue(manual)
  await mostrar(<AsistenciaSesionPagina />, ['clases', '', 'asistenciaSesion'], manual)
  expect(boton('Guardar asistencia').disabled).toBe(true)
  pulsar('tbody tr:nth-child(1) input[value="AUSENTE"]')
  pulsar('input[value="AUTOMATICA"]')
  expect(document.body.textContent).toContain('Hay marcas sin guardar')
  act(() => boton('Cancelar').click())
  pulsar('tbody tr:nth-child(2) input[value="PRESENTE"]')
  act(() => boton('Sí, marcar Presente').click())
  pulsar('tbody tr:nth-child(3) input[value="JUSTIFICADA"]')
  act(() => document.querySelectorAll<HTMLInputElement>('input[name="tipo"]')[1]!.click())
  guardarDialogo()
  await act(async () => boton('Guardar asistencia').click())
  expect(guardar).toHaveBeenCalledWith('', [
    { participanteId: '1', estado: 'AUSENTE' },
    { participanteId: '2', estado: 'PRESENTE', confirmarSinEvidencia: true },
    { participanteId: '3', estado: 'JUSTIFICADA', tipoJustificacion: 'JUSTIFICACION_POSTERIOR' },
  ])
})

it('HU-62 resalta únicamente más de 30 % e identifica presencias sin evidencia', async () => {
  await mostrar(<ReporteSesiones />, ['reporteSesiones', 'TODAS'], [3, 4].map(corregidos => ({
    claseId: String(corregidos), curso: 'Curso', sesion: 'Sesión', modo: 'AUTOMATICA', inscritos: 10, corregidos,
    presentesSinEvidencia: 1,
  })))
  const filas = document.querySelectorAll('tbody tr')
  expect(filas[0]!.textContent).not.toContain('Más del 30 %')
  expect(filas[1]!.textContent).toContain('Más del 30 %')
  expect(filas[1]!.querySelector('a')?.getAttribute('href')).toBe('/admin/clases/4/asistencia')
  expect(filas[0]!.textContent).toContain('Sin QR ni conexión: 1')
})
