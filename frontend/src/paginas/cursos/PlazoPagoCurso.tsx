import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Entrada } from '@/components/ui/Entrada'
import { esApiError, mensajeDeError } from '@/lib/api'
import { aIsoLima, deIsoLima, limiteSugerido, textoLimite } from '@/lib/plazoPago'
import { cursos, type DetalleCurso } from '@/servicios/cursos'

const tarjeta = 'flex flex-col gap-4 rounded-xl border border-line bg-white p-4 shadow-[0_1px_1px_rgba(0,0,0,0.05)] sm:p-6'
const tituloSeccion = 'font-serif text-xl leading-7 font-bold text-ink'
const FUTURA = 'La fecha límite debe ser posterior a este momento.'

function useGuardarCurso(id: string) {
  const cache = useQueryClient()
  return async (curso: DetalleCurso) => {
    cache.setQueryData(['curso', id], curso)
    await Promise.all(['cursos', 'catalogo'].map((clave) => cache.invalidateQueries({ queryKey: [clave] })))
  }
}

const errorDeLimite = (error: unknown) => (esApiError(error) ? error.fields.limite : undefined)

/** HU-60 · Secciones «Plazo de pago» y «Pago» de la edición del curso. */
export function PlazoPagoCurso({ curso }: { curso: DetalleCurso }) {
  if (curso.modalidad === 'GRABADO') {
    return (
      <section className={tarjeta} aria-labelledby="titulo-plazo">
        <h2 id="titulo-plazo" className={tituloSeccion}>Plazo de pago</h2>
        <p className="text-sm text-muted">En cursos grabados se paga en cualquier momento.</p>
      </section>
    )
  }
  return (
    <>
      <FechaLimite key={curso.plazoPago?.limite ?? 'sin-limite'} curso={curso} />
      {curso.plazoPago?.cerrado && <PagoCerradoAdmin curso={curso} />}
    </>
  )
}

function FechaLimite({ curso }: { curso: DetalleCurso }) {
  const guardado = curso.plazoPago ? deIsoLima(curso.plazoPago.limite) : { fecha: '', hora: '' }
  const [fecha, cambiarFecha] = useState(guardado.fecha)
  const [hora, cambiarHora] = useState(guardado.hora)
  const [errorLocal, cambiarErrorLocal] = useState('')
  const alGuardar = useGuardarCurso(curso.id)
  const guardar = useMutation({
    mutationFn: (limite: string | null) => cursos.definirPlazoPago(curso.id, limite),
    onSuccess: async (actualizado, limite) => {
      await alGuardar(actualizado)
      toast.success(limite ? 'Plazo de pago guardado.' : 'El curso quedó sin fecha límite de pago.')
    },
  })
  const cerrado = !!curso.plazoPago?.cerrado
  const sugerido = limiteSugerido(curso.sesiones)
  const [abiertaEn] = useState(() => Date.now())
  const error = errorLocal || errorDeLimite(guardar.error)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    guardar.reset()
    if (!fecha && !hora) {
      cambiarErrorLocal(curso.plazoPago ? '' : 'Ingresa la fecha y la hora límite.')
      if (curso.plazoPago) guardar.mutate(null)
      return
    }
    if (!fecha || !hora) return cambiarErrorLocal('Completa la fecha y la hora límite.')
    const limite = aIsoLima(fecha, hora)
    if (Date.parse(limite) <= Date.now()) return cambiarErrorLocal(FUTURA)
    cambiarErrorLocal('')
    guardar.mutate(limite)
  }

  return (
    <form noValidate onSubmit={enviar} className={tarjeta} aria-labelledby="titulo-plazo">
      <h2 id="titulo-plazo" className={tituloSeccion}>Plazo de pago</h2>
      <fieldset disabled={cerrado || guardar.isPending} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Campo etiqueta="Fecha límite de pago" error={error}>
          <Entrada type="date" value={fecha} estado={error ? 'error' : 'normal'} onChange={(e) => cambiarFecha(e.target.value)} />
        </Campo>
        <Campo etiqueta="Hora límite">
          <Entrada type="time" value={hora} onChange={(e) => cambiarHora(e.target.value)} />
        </Campo>
      </fieldset>
      <p className="text-sm leading-5 text-muted">
        Sugerido: 2 horas antes de la primera sesión{sugerido ? ` (${textoLimite(sugerido)})` : ''}. En cursos grabados se paga en cualquier momento.
      </p>
      {guardar.isError && !errorDeLimite(guardar.error) && <p role="alert" className="text-sm text-danger">{mensajeDeError(guardar.error, 'No pudimos guardar el plazo.')}</p>}
      {!cerrado && (
        <div className="flex flex-wrap justify-end gap-3">
          {sugerido && Date.parse(sugerido) > abiertaEn && (
            <Boton variante="secundario" disabled={guardar.isPending} onClick={() => {
              const valores = deIsoLima(sugerido)
              cambiarFecha(valores.fecha)
              cambiarHora(valores.hora)
              cambiarErrorLocal('')
            }}>Usar sugerido</Boton>
          )}
          <Boton type="submit" cargando={guardar.isPending}>Guardar plazo</Boton>
        </div>
      )}
    </form>
  )
}

function PagoCerradoAdmin({ curso }: { curso: DetalleCurso }) {
  const [abierto, cambiarAbierto] = useState(false)
  const cerrar = useCallback(() => cambiarAbierto(false), [])
  return (
    <section className={tarjeta} aria-labelledby="titulo-pago">
      <h2 id="titulo-pago" className={tituloSeccion}>Pago</h2>
      <Aviso tipo="advertencia" titulo="El pago está cerrado">El plazo venció el {textoLimite(curso.plazoPago!.limite)}</Aviso>
      <Boton variante="secundario" className="self-start" onClick={() => cambiarAbierto(true)}>Reabrir pago</Boton>
      {abierto && <ReabrirPago curso={curso} onCerrar={cerrar} />}
    </section>
  )
}

function ReabrirPago({ curso, onCerrar }: { curso: DetalleCurso; onCerrar: () => void }) {
  const [fecha, cambiarFecha] = useState('')
  const [hora, cambiarHora] = useState('')
  const [cupos, cambiarCupos] = useState('0')
  const [errores, cambiarErrores] = useState<{ limite?: string; cuposAdicionales?: string }>({})
  const alGuardar = useGuardarCurso(curso.id)
  const reabrir = useMutation({
    mutationFn: (entrada: Parameters<typeof cursos.reabrirPago>[1]) => cursos.reabrirPago(curso.id, entrada),
    onSuccess: async (actualizado) => {
      toast.success('Pago reabierto.')
      await alGuardar(actualizado)
    },
    onError: (error) => { if (esApiError(error)) cambiarErrores(error.fields) },
  })

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    const cuposAdicionales = Number(cupos)
    const limite = fecha && hora ? aIsoLima(fecha, hora) : ''
    const nuevos = {
      ...(!limite ? { limite: 'Ingresa la nueva fecha y hora límite.' } : Date.parse(limite) <= Date.now() && { limite: FUTURA }),
      ...((!cupos.trim() || !Number.isInteger(cuposAdicionales) || cuposAdicionales < 0 || cuposAdicionales > 1000)
        && { cuposAdicionales: 'Ingresa un número entero de 0 a 1000.' }),
    }
    cambiarErrores(nuevos)
    reabrir.reset()
    if (!Object.keys(nuevos).length) reabrir.mutate({ limite, cuposAdicionales })
  }

  return (
    <Dialogo abierto onCerrar={onCerrar} titulo="Reabrir pago" acciones={<>
      <Boton variante="secundario" onClick={onCerrar} disabled={reabrir.isPending}>Cancelar</Boton>
      <Boton type="submit" form="formulario-reabrir" cargando={reabrir.isPending}>Reabrir pago</Boton>
    </>}>
      <form id="formulario-reabrir" noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nueva fecha límite" error={errores.limite}>
            <Entrada data-autofocus type="date" value={fecha} estado={errores.limite ? 'error' : 'normal'} onChange={(e) => cambiarFecha(e.target.value)} />
          </Campo>
          <Campo etiqueta="Hora">
            <Entrada type="time" value={hora} onChange={(e) => cambiarHora(e.target.value)} />
          </Campo>
        </div>
        <Campo etiqueta="Cupos adicionales" error={errores.cuposAdicionales}>
          <Entrada type="number" inputMode="numeric" min={0} max={1000} step={1} value={cupos} estado={errores.cuposAdicionales ? 'error' : 'normal'} onChange={(e) => cambiarCupos(e.target.value)} />
        </Campo>
        <p className="text-sm text-muted">Los docentes podrán volver a pagar en línea.</p>
        {reabrir.isError && !Object.keys(errores).length && <p role="alert" className="text-sm text-danger">{mensajeDeError(reabrir.error, 'No pudimos reabrir el pago.')}</p>}
      </form>
    </Dialogo>
  )
}
