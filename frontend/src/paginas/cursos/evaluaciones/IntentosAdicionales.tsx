import { useCallback, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { evaluaciones, type IntentosAgotados } from '@/servicios/evaluaciones'

export function IntentosAdicionales({ cursoId, actorId }: { cursoId: string; actorId: string }) {
  const [pagina, irA] = useState(1)
  const [seleccion, seleccionar] = useState<IntentosAgotados | null>(null)
  const [motivo, escribir] = useState('')
  const consulta = useQuery({
    queryKey: ['intentosAgotados', cursoId, actorId, pagina],
    queryFn: () => evaluaciones.agotados(cursoId, pagina),
    refetchOnWindowFocus: true, retry: false, gcTime: 0,
  })
  const cambio = useMutation({
    mutationFn: (persona: IntentosAgotados) => evaluaciones.autorizar(cursoId, persona, motivo.trim()),
    onSuccess: () => {
      seleccionar(null)
      escribir('')
    },
    onSettled: () => consulta.refetch(),
  })
  const cerrar = useCallback(() => {
    if (!cambio.isPending) seleccionar(null)
  }, [cambio.isPending])

  function abrir(persona: IntentosAgotados) {
    cambio.reset()
    escribir('')
    seleccionar(persona)
  }

  return <section aria-labelledby="intentos-adicionales" className="space-y-3 rounded-xl border border-line bg-white p-4 sm:p-6">
    <h2 id="intentos-adicionales" className="font-serif text-xl font-bold text-ink">Intentos adicionales</h2>
    <p className="text-sm text-muted">Puedes autorizar un intento a quien agotó los disponibles. Las reglas de la evaluación se mantienen.</p>
    {cambio.isSuccess && <Aviso tipo="exito" titulo="Intento adicional autorizado">
      {cambio.variables.nombre} · {cambio.variables.titulo}
    </Aviso>}
    {consulta.isPending ? <Cargando texto="Consultando intentos…" /> : consulta.isError ? (
      <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos consultar los intentos.')} onReintentar={consulta.refetch} />
    ) : <>
      {consulta.data.items.length === 0 && <p className="text-sm text-muted">
        {pagina === 1 ? 'Nadie ha agotado sus intentos.' : 'No quedan resultados en esta página.'}
      </p>}
      <ul className="divide-y divide-line">
        {consulta.data.items.map(persona => <li key={`${persona.evaluacionId}-${persona.usuarioId}`}
          className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm wrap-anywhere">
          <div className="min-w-0">
            <h3 className="font-semibold text-ink">{persona.nombre} · ID {persona.usuarioId}</h3>
            <p>{persona.titulo}</p>
            <p className="text-muted">Intentos usados: {persona.intentosUsados}</p>
          </div>
          <Boton variante="secundario" disabled={cambio.isPending} onClick={() => abrir(persona)}>Autorizar intento</Boton>
        </li>)}
      </ul>
      {(pagina > 1 || consulta.data.hayMas) && <div className="flex flex-wrap gap-2">
        <Boton variante="secundario" disabled={pagina === 1} onClick={() => irA(pagina - 1)}>Anterior</Boton>
        <Boton variante="secundario" disabled={!consulta.data.hayMas} onClick={() => irA(pagina + 1)}>Siguiente</Boton>
      </div>}
    </>}
    {seleccion && !consulta.isError && <Dialogo abierto titulo="Autorizar un intento adicional" onCerrar={cerrar} acciones={<>
      <Boton variante="secundario" disabled={cambio.isPending} onClick={cerrar}>Cancelar</Boton>
      <Boton cargando={cambio.isPending} disabled={!motivo.trim()} onClick={() => cambio.mutate(seleccion)}>Confirmar</Boton>
    </>}>
      <p className="text-sm wrap-anywhere"><strong>{seleccion.nombre} · ID {seleccion.usuarioId}</strong><br />{seleccion.titulo}</p>
      <Campo etiqueta="Motivo" obligatorio ayuda="Quedará registrado junto a tu identidad y la fecha. Máximo 500 caracteres.">
        <textarea data-autofocus required rows={3} maxLength={500} disabled={cambio.isPending} value={motivo}
          onChange={evento => escribir(evento.target.value)}
          className="block w-full rounded-lg border border-muted-3 p-3 text-base text-ink focus-visible:outline-brand sm:text-sm" />
      </Campo>
      {cambio.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(cambio.error, 'No pudimos autorizar el intento.')}</p>}
    </Dialogo>}
  </section>
}
