import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy } from 'lucide-react'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui/Boton'
import { Dialogo } from '@/components/ui/Dialogo'
import { Segmentado } from '@/components/ui/Segmentado'
import { mensajeDeError } from '@/lib/api'
import { enlaceInvitado, invitados, type ModoEspera } from '@/servicios/invitados'

/** Figma 14/12 · El anfitrión decide quién espera y genera enlaces de invitado. */
export function ControlInvitados({ reunionId, modo, alDarAccesoDirecto }: {
  reunionId: string; modo: ModoEspera; alDarAccesoDirecto?: () => void
}) {
  const cliente = useQueryClient()
  const [enlace, cambiarEnlace] = useState<string | null>(null)
  const cerrar = useCallback(() => cambiarEnlace(null), [])
  const avisar = (error: unknown) => { toast.error(mensajeDeError(error, 'No pudimos completar la acción. Inténtalo otra vez.')) }
  const espera = useMutation({ mutationFn: (valor: ModoEspera) => invitados.cambiarEspera(reunionId, valor), onSuccess: async datos => {
    // Al pasar desde TODOS, los inscritos que ya esperaban también necesitan la orden de admisión.
    if (datos.modo === 'INVITADOS') alDarAccesoDirecto?.()
    await Promise.all([cliente.invalidateQueries({ queryKey: ['reunion', reunionId] }), cliente.invalidateQueries({ queryKey: ['reuniones'] })])
  }, onError: avisar })
  const generar = useMutation({ mutationFn: () => invitados.generar(reunionId), onSuccess: ({ codigo }) => cambiarEnlace(enlaceInvitado(codigo)), onError: avisar })
  const copiar = () => {
    if (!navigator.clipboard) { toast.error('Selecciona el enlace y cópialo.'); return }
    void navigator.clipboard.writeText(enlace!).then(() => toast.success('Enlace copiado.'), () => toast.error('No se pudo copiar. Selecciona el enlace y cópialo.'))
  }

  return (
    <section aria-label="Invitados" className="flex flex-col gap-2 rounded-lg border border-line p-3">
      <p className="text-xs text-muted">Sala de espera</p>
      <Segmentado etiqueta="Sala de espera" valor={modo} onCambiar={valor => espera.mutate(valor)} deshabilitado={espera.isPending}
        opciones={[{ valor: 'INVITADOS', texto: 'Solo invitados' }, { valor: 'TODOS', texto: 'Todos' }]} />
      <button type="button" onClick={() => generar.mutate()} disabled={generar.isPending}
        className="h-8 rounded-lg text-xs font-semibold text-brand ring-1 ring-brand ring-inset hover:bg-brand-soft disabled:opacity-50">
        Generar enlace de invitado
      </button>
      <Dialogo abierto={enlace !== null} onCerrar={cerrar} titulo="Enlace de invitado" acciones={<>
        <Boton onClick={copiar} data-autofocus>Copiar enlace</Boton>
        <Boton variante="secundario" onClick={cerrar}>Cerrar</Boton>
      </>}>
        <label className="flex flex-col gap-1.5 text-sm text-ink">
          Copia y envía este enlace
          <span className="flex items-center gap-2 rounded-lg border border-muted-3 px-3">
            <input readOnly value={enlace ?? ''} onFocus={e => e.target.select()} className="h-10 min-w-0 flex-1 bg-transparent outline-none" />
            <Copy className="size-4 text-muted" aria-hidden />
          </span>
        </label>
        <p className="text-sm text-muted">Sirve para una sola persona y vence al finalizar la sesión. El invitado esperará hasta que lo admitas.</p>
      </Dialogo>
    </section>
  )
}
