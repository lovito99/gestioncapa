import { fechaConAnio } from '@/lib/formato'
import { analizarEnlace, type Grabacion } from '@/servicios/grabaciones'

/** «Lun. 9 dic. 2026 · 1 h 52 min · Google Drive» */
export function detalleGrabacion({ fecha, url, duracionMinutos }: Grabacion) {
  const duracion = !duracionMinutos ? null : duracionMinutos < 60 ? `${duracionMinutos} min` : `${Math.floor(duracionMinutos / 60)} h ${duracionMinutos % 60} min`
  const drive = url && analizarEnlace(url)?.fuente === 'DRIVE' ? 'Google Drive' : null
  return [fechaConAnio(fecha), duracion, drive].filter(Boolean).join(' · ')
}
