import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { esApiError, mensajeDeError } from '@/lib/api'
import { constancias, type ResultadoConstancias } from '@/servicios/constancias'

const ESTADOS = {
  VALIDO: { texto: 'Válida', tono: 'exito' },
  ANULADO: { texto: 'Anulada', tono: 'peligro' },
  REEMPLAZADO: { texto: 'Reemplazada', tono: 'advertencia' },
} as const

const fechaNumerica = (iso: string) =>
  new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Lima' }).format(new Date(iso))

/** HU-61 · Constancias por DNI y primer apellido, sin iniciar sesión. */
export function ConsultaPorDni() {
  const [dni, cambiarDni] = useState('')
  const [apellido, cambiarApellido] = useState('')
  const [erroresLocales, cambiarErrores] = useState<{ dni?: string; primerApellido?: string }>({})
  const consulta = useMutation({
    mutationFn: constancias.consultar,
    gcTime: 0,
  })
  const errores = esApiError(consulta.error) ? consulta.error.fields : erroresLocales

  /** Al editar los datos se quita el resultado anterior: nunca queda junto a otra persona. */
  const editar = (cambiar: (valor: string) => void) => (valor: string) => {
    cambiar(valor)
    cambiarErrores({})
    consulta.reset()
  }

  function consultar(evento: FormEvent) {
    evento.preventDefault()
    const primerApellido = apellido.trim()
    const nuevos = {
      ...(!/^\d{8}$/.test(dni) && { dni: 'El DNI debe tener 8 números.' }),
      ...(!primerApellido && { primerApellido: 'Escribe tu primer apellido.' }),
    }
    cambiarErrores(nuevos)
    consulta.reset()
    if (!Object.keys(nuevos).length) consulta.mutate({ dni, primerApellido })
  }

  return (
    <>
      <form noValidate onSubmit={consultar} className="flex flex-col gap-4 rounded-xl border border-line bg-white p-4 sm:p-6">
        <Campo etiqueta="DNI" error={errores.dni}>
          <Entrada value={dni} onChange={(e) => editar(cambiarDni)(e.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength={8}
            autoComplete="off" placeholder="8 dígitos" estado={errores.dni ? 'error' : 'normal'} />
        </Campo>
        <Campo etiqueta="Primer apellido" error={errores.primerApellido}>
          <Entrada value={apellido} onChange={(e) => editar(cambiarApellido)(e.target.value)} maxLength={60}
            autoComplete="off" placeholder="Ej.: Ccahuana" estado={errores.primerApellido ? 'error' : 'normal'} />
        </Campo>
        <Boton type="submit" cargando={consulta.isPending} className="h-12 sm:h-10 sm:self-end">Consultar</Boton>
      </form>
      <div aria-live="polite" className="flex flex-col gap-3">
        {consulta.isError && !Object.keys(errores).length && (
          esApiError(consulta.error, 'CONSTANCIAS_NO_ENCONTRADAS') ? (
            <Aviso tipo="error" titulo="No encontramos constancias con esos datos">Revisa el DNI y el primer apellido.</Aviso>
          ) : esApiError(consulta.error, 'DEMASIADAS_CONSULTAS') ? (
            <Aviso tipo="advertencia" titulo="Demasiadas consultas">Espera un minuto e inténtalo de nuevo.</Aviso>
          ) : (
            <Aviso tipo="error" titulo="No pudimos consultar">{mensajeDeError(consulta.error, 'Intenta de nuevo.')}</Aviso>
          )
        )}
        {consulta.data && <Resultados resultado={consulta.data} />}
      </div>
    </>
  )
}

function Resultados({ resultado }: { resultado: ResultadoConstancias }) {
  return (
    <section aria-label="Constancias encontradas" className="flex flex-col gap-3">
      <h2 className="text-base font-medium wrap-anywhere text-ink">{resultado.nombre} · DNI {resultado.dniEnmascarado}</h2>
      <ul className="flex flex-col gap-2">
        {resultado.constancias.map((constancia) => (
          <li key={constancia.codigo} className="flex flex-col gap-2 rounded-xl border border-line bg-white p-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="min-w-0 flex-1 wrap-anywhere">
              <p className="text-base font-medium text-ink">{constancia.curso}</p>
              <p className="text-sm text-muted">{constancia.horasLectivas} horas · emitida el {fechaNumerica(constancia.emitidoEn)}</p>
            </div>
            <span className="self-start sm:self-auto"><Etiqueta tono={ESTADOS[constancia.estado].tono}>{ESTADOS[constancia.estado].texto}</Etiqueta></span>
            <Link to={`/verificar/${encodeURIComponent(constancia.codigo)}`} aria-label={`Ver la constancia ${constancia.codigo} de ${constancia.curso}`}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-brand bg-white px-5 text-sm font-semibold text-brand hover:bg-brand-soft">
              Ver
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
