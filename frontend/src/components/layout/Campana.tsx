import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, X } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Boton } from '@/components/ui/Boton'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta, horaCorta } from '@/lib/formato'
import { avisos, destinoAviso, titulosAviso, type Aviso } from '@/servicios/avisos'
import { useModal } from './useModal'

export function Campana({ usuarioId }: { usuarioId: string }) {
  const navegar = useNavigate()
  const cache = useQueryClient()
  const panel = useRef<HTMLDivElement>(null)
  const [abierto, abrir] = useState(false)
  const [cursores, cambiarCursores] = useState<string[]>([])
  const antesDe = cursores.at(-1)
  const consulta = useQuery({
    queryKey: ['avisos', usuarioId, antesDe],
    queryFn: ({ signal }) => avisos.listar(antesDe, signal),
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    retry: false,
  })
  const lectura = useMutation({
    mutationFn: (aviso: Aviso) => avisos.leer(aviso.id),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['avisos', usuarioId] }) },
  })
  const { reset } = lectura
  const cerrar = useCallback(() => {
    reset()
    abrir(false)
    cambiarCursores([])
  }, [reset])
  useModal(abierto, cerrar, panel)

  const seleccionar = (aviso: Aviso) => {
    const ir = () => {
      cerrar()
      navegar(destinoAviso(aviso))
    }
    if (aviso.leidoEn) ir()
    else lectura.mutate(aviso, { onSuccess: ir })
  }
  const total = consulta.data?.noLeidas
  const siguiente = consulta.data?.siguiente
  const pendientes = total === undefined ? 'Notificaciones' : `Notificaciones, ${total} sin leer`

  return <>
    <button type="button" aria-label={pendientes} aria-haspopup="dialog" aria-expanded={abierto}
      className="relative grid size-10 place-items-center rounded-lg text-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand"
      onClick={() => { abrir(true); void consulta.refetch() }}>
      <Bell size={21} aria-hidden />
      {!!total && <span aria-hidden className="absolute top-0 right-0 min-w-4 rounded-full bg-brand px-1 text-[11px] leading-4 font-semibold text-white">
        {total > 99 ? '99+' : total}
      </span>}
    </button>
    {abierto && createPortal(
      <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onMouseDown={e => { if (e.target === e.currentTarget) cerrar() }}>
        <div ref={panel} role="dialog" aria-modal="true" aria-label="Notificaciones" tabIndex={-1}
          className="flex h-full w-full max-w-100 flex-col bg-white shadow-xl outline-none">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="font-serif text-xl font-bold text-ink">Notificaciones</h2>
            <button type="button" aria-label="Cerrar notificaciones" onClick={cerrar} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2"><X aria-hidden /></button>
          </div>
          {lectura.isError && <p role="alert" className="p-4 text-sm text-danger">{mensajeDeError(lectura.error, 'No pudimos abrir el aviso. Intenta nuevamente.')}</p>}
          {consulta.isPending ? <p className="p-4 text-muted">Cargando avisos…</p>
            : consulta.isError ? <div className="space-y-3 p-4"><p role="alert">No pudimos cargar tus avisos.</p>
              <Boton variante="secundario" onClick={() => void consulta.refetch()}>Reintentar</Boton></div>
            : <ul key={antesDe} className="flex-1 divide-y divide-line overflow-y-auto">
              {!consulta.data.items.length && <li className="p-5 text-sm text-muted">Aún no tienes notificaciones.</li>}
              {consulta.data.items.map(aviso => <li key={aviso.id}>
                <button type="button" onClick={() => seleccionar(aviso)} disabled={lectura.isPending}
                  className={`flex w-full flex-col gap-1 px-5 py-4 text-left text-sm wrap-anywhere hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${aviso.leidoEn ? '' : 'bg-brand-soft'}`}>
                  <span className="flex w-full items-center justify-between gap-2">
                    <strong className="text-ink">{titulosAviso[aviso.tipo]}</strong>
                    <span className={aviso.leidoEn ? 'text-xs text-muted' : 'shrink-0 text-xs font-bold text-brand'}>{aviso.leidoEn ? 'Leído' : 'Sin leer'}</span>
                  </span>
                  <span className="text-ink-2">{aviso.nombre}</span>
                  <time className="text-xs text-muted" dateTime={aviso.creadoEn}>{fechaCompleta(aviso.creadoEn)} · {horaCorta(aviso.creadoEn)}</time>
                </button>
              </li>)}
            </ul>}
          {(antesDe || siguiente) && <div className="flex justify-between border-t border-line p-4">
            <Boton variante="secundario" disabled={!antesDe || lectura.isPending} onClick={() => cambiarCursores(cursores.slice(0, -1))}>Más recientes</Boton>
            <Boton variante="secundario" disabled={!siguiente || lectura.isPending} onClick={() => siguiente && cambiarCursores([...cursores, siguiente])}>Anteriores</Boton>
          </div>}
        </div>
      </div>, document.body)}
  </>
}
