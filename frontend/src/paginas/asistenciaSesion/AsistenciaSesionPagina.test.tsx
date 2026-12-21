// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders } from 'axios'
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { toast } from 'sonner'
import { expect, it, onTestFinished, vi } from 'vitest'
import { api } from '@/lib/api'
import { asistenciaSesion, type AsistenciaSesion } from '@/servicios/asistenciaSesion'
import { AsistenciaSesionPagina } from './AsistenciaSesionPagina'
import { MenuDescarga } from './MenuDescarga'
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

it('HU-63 avisa sin pedir un archivo para la sesión sin inscritos', async () => {
  const aviso = vi.spyOn(toast, 'info')
  const descargar = vi.spyOn(asistenciaSesion, 'descargarSesion')
  await mostrar(<AsistenciaSesionPagina />, ['clases', '', 'asistenciaSesion'], { ...inicial, registros: [] })
  act(() => boton('Descargar').click())
  expect(aviso).toHaveBeenCalledWith(expect.stringContaining('inscritos'))
  expect(descargar).not.toHaveBeenCalled()
})

it.each([['xlsx', 'Excel (.xlsx)'], ['pdf', 'PDF']])('HU-63 guarda la planilla en %s', async (formato, etiqueta) => {
  const descargar = vi.fn().mockResolvedValue(new Blob(['datos']))
  const guardar = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  await mostrar(<MenuDescarga que="Planilla" nombre="planilla-123" descargar={descargar} />, [], {})
  expect(document.querySelector('summary')?.textContent).toBe('Descargar planilla')
  pulsar('summary')
  await act(async () => boton(`Planilla en ${etiqueta}`).click())
  expect(descargar).toHaveBeenCalledWith(formato)
  expect(guardar.mock.contexts[0]).toMatchObject({ download: `planilla-123.${formato}` })
})

it('HU-63 muestra el mensaje del 409 recibido como blob sin guardar la respuesta', async () => {
  const aviso = vi.spyOn(toast, 'info')
  const guardar = vi.spyOn(HTMLAnchorElement.prototype, 'click')
  const mensaje = 'No hay inscritos en este curso.'
  const adaptador = api.defaults.adapter
  onTestFinished(() => { api.defaults.adapter = adaptador })
  api.defaults.adapter = async config => {
    const data = new Blob([JSON.stringify({ code: 'SIN_REGISTROS', message: mensaje })], { type: 'application/json' })
    throw new AxiosError('Conflict', 'ERR_BAD_REQUEST', config, undefined, {
      status: 409, statusText: 'Conflict', headers: new AxiosHeaders(), config, data,
    })
  }
  await mostrar(<MenuDescarga que="Planilla" nombre="planilla-123" descargar={formato => asistenciaSesion.descargarPlanilla('123', formato)} />, [], {})
  pulsar('summary')
  await act(async () => boton('Planilla en PDF').click())
  expect(aviso).toHaveBeenCalledWith(mensaje)
  expect(guardar).not.toHaveBeenCalled()
})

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
