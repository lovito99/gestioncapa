import { useCallback, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Dialogo } from '@/components/ui/Dialogo'
import { api, mensajeDeError } from '@/lib/api'
import { capacidades } from '@/lib/capacidades'
import { fechaConAnio, hora12 } from '@/lib/formato'
import type { SesionCurso } from '@/servicios/cursos'
import { lugarSesion } from './reglasSesion'

/** HU-24 · Cancelar una sesión. El motivo solo se pide cuando el backend lo guarde (`VITE_CANCELAR_SESION`). */
export function CancelarSesion({ cursoId, sesion, nombre, inscritos }: { cursoId: string; sesion: SesionCurso; nombre: string; inscritos: number }) {
  const cache = useQueryClient()
  const [abierto, abrir] = useState(false)
  const cerrar = useCallback(() => abrir(false), [])
  const cancelar = useMutation({
    mutationFn: async (motivo: string) => { await api.post(`/clases/${sesion.id}/cancelar`, motivo ? { motivo } : undefined) },
    onSuccess: async () => {
      abrir(false)
      await Promise.all([cache.invalidateQueries({ queryKey: ['curso', cursoId] }), cache.invalidateQueries({ queryKey: ['clases'] })])
    },
  })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    cancelar.mutate(String(new FormData(evento.currentTarget).get('motivo') ?? '').trim())
  }
  const formulario = `cancelar-${sesion.id}`
  return <>
    <button type="button" aria-label={`Cancelar ${nombre}`} onClick={() => { cancelar.reset(); abrir(true) }}
      className="inline-flex h-9 items-center rounded-lg px-2.5 text-sm font-semibold text-danger hover:bg-danger-soft">Cancelar</button>
    <Dialogo abierto={abierto} onCerrar={cerrar} titulo={`Cancelar la ${nombre}`} acciones={<>
      <Boton variante="secundario" onClick={cerrar}>Volver</Boton>
      <Boton type="submit" form={formulario} variante="peligro" cargando={cancelar.isPending}>Cancelar sesión</Boton>
    </>}>
      <form id={formulario} onSubmit={enviar} className="flex flex-col gap-3 text-left text-sm font-normal text-ink">
        <p className="text-muted">{fechaConAnio(sesion.fecha)}, {hora12(sesion.horaInicio)} · {lugarSesion(sesion)}</p>
        <Aviso tipo="advertencia" titulo={`${inscritos} ${inscritos === 1 ? 'inscrito recibirá' : 'inscritos recibirán'} un aviso`}>
          La sesión dejará de aparecer como pendiente y no se podrá abrir su QR ni su sala.
        </Aviso>
        {capacidades.cancelarSesion && <label className="flex flex-col gap-1.5 font-semibold">
          Motivo de la cancelación *
          <textarea name="motivo" required maxLength={500} rows={3} placeholder="Explica por qué se cancela" data-autofocus
            className="rounded-lg border border-muted-3 p-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-brand-light" />
        </label>}
        {cancelar.isError && <Aviso tipo="error" titulo={mensajeDeError(cancelar.error, 'No pudimos cancelar la sesión.')} />}
      </form>
    </Dialogo>
  </>
}
