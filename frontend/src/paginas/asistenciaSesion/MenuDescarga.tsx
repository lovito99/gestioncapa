import { useMutation } from '@tanstack/react-query'
import { ChevronDown, Download } from 'lucide-react'
import { useRef } from 'react'
import { toast } from 'sonner'
import { mensajeDeError } from '@/lib/api'
import type { FormatoDescarga } from '@/servicios/asistenciaSesion'

const FORMATOS: [FormatoDescarga, string][] = [['xlsx', 'Excel (.xlsx)'], ['pdf', 'PDF']]

/** «Descargar ▾» con las dos salidas del Figma (Excel y PDF). */
export function MenuDescarga({ nombre, que, descargar }: {
  /** Nombre del archivo sin extensión */
  nombre: string
  /** «Asistencia» o «Planilla», para las opciones del menú */
  que: string
  descargar: (formato: FormatoDescarga) => Promise<Blob>
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  const bajar = useMutation({
    mutationFn: async (formato: FormatoDescarga) => {
      const url = URL.createObjectURL(await descargar(formato))
      const enlace = Object.assign(document.createElement('a'), { href: url, download: `${nombre}.${formato}` })
      enlace.click()
      URL.revokeObjectURL(url)
    },
    onError: error => toast.error(mensajeDeError(error, 'No pudimos descargar el archivo. Inténtalo otra vez.')),
  })

  return (
    <details ref={menu} className="relative">
      <summary className="inline-flex h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-semibold text-brand hover:bg-brand-soft [&::-webkit-details-marker]:hidden">
        <Download className="size-4" aria-hidden />
        {bajar.isPending ? 'Descargando…' : 'Descargar'}
        <ChevronDown className="size-4" aria-hidden />
      </summary>
      <ul className="absolute left-0 z-20 mt-1 w-60 sm:right-0 sm:left-auto rounded-lg border border-line bg-white p-1 shadow-lg">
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
