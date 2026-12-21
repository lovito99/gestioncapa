import { useMutation } from '@tanstack/react-query'
import { ChevronDown, Download } from 'lucide-react'
import { useRef } from 'react'
import { toast } from 'sonner'
import { esApiError, mensajeDeError } from '@/lib/api'
import type { FormatoDescarga } from '@/servicios/asistenciaSesion'
import { guardarDescarga } from '@/servicios/historial'

const FORMATOS: [FormatoDescarga, string][] = [['xlsx', 'Excel (.xlsx)'], ['pdf', 'PDF']]
const estiloBoton = 'inline-flex h-10 w-fit shrink-0 cursor-pointer list-none items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-semibold text-brand hover:bg-brand-soft [&::-webkit-details-marker]:hidden'

/** «Descargar ▾» con las dos salidas del Figma (Excel y PDF). */
export function MenuDescarga({ nombre, que, descargar, sinDatos }: {
  /** Nombre del archivo sin extensión */
  nombre: string
  /** «Asistencia» o «Planilla», para las opciones del menú */
  que: 'Asistencia' | 'Planilla'
  sinDatos?: string
  descargar: (formato: FormatoDescarga) => Promise<Blob>
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  const titulo = que === 'Planilla' ? 'Descargar planilla' : 'Descargar'
  const bajar = useMutation({
    mutationFn: async (formato: FormatoDescarga) => {
      guardarDescarga(await descargar(formato), `${nombre}.${formato}`)
    },
    onError: error => {
      if (esApiError(error, 'SIN_REGISTROS')) toast.info(error.message)
      else toast.error(mensajeDeError(error, 'No pudimos descargar el archivo. Inténtalo otra vez.'))
    },
  })

  if (sinDatos) return <button type="button" className={estiloBoton} onClick={() => toast.info(sinDatos)}>
    <Download className="size-4" aria-hidden />{titulo}
  </button>

  return (
    <details ref={menu} className="relative w-fit shrink-0">
      <summary className={estiloBoton}>
        <Download className="size-4" aria-hidden />
        {bajar.isPending ? 'Descargando…' : titulo}
        <ChevronDown className="size-4" aria-hidden />
      </summary>
      <ul className={`absolute z-20 mt-1 w-60 rounded-lg border border-line bg-white p-1 shadow-lg ${que === 'Planilla' ? 'left-0' : 'max-sm:left-0 sm:right-0'}`}>
        {FORMATOS.map(([formato, texto]) => (
          <li key={formato}>
            <button type="button" disabled={bajar.isPending} onClick={() => { menu.current!.open = false; bajar.mutate(formato) }}
              className="w-full rounded-md px-3 py-2 text-left text-sm text-ink hover:bg-surface-2">
              {que} en {texto}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
