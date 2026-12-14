import { useId, type ComponentPropsWithRef } from 'react'
import type { PaqueteLegal } from '@/types/legal'

type Entrada = ComponentPropsWithRef<'input'>
export function CasillasLegales({ paquete, terminos = {}, privacidad = {}, errorTerminos, errorPrivacidad }: {
  paquete: PaqueteLegal; terminos?: Entrada; privacidad?: Entrada; errorTerminos?: string; errorPrivacidad?: string
}) {
  const id = useId()
  return <fieldset className="flex flex-col gap-4">
    <legend className="mb-2 text-sm font-semibold text-ink">Lectura y aceptación</legend>
    {([
      { clave: 'terminos', texto: 'He leído y acepto los términos y condiciones', ruta: '/terminos', entrada: terminos, error: errorTerminos },
      { clave: 'privacidad', texto: 'He leído y consiento el tratamiento de mis datos personales según el texto informado', ruta: '/privacidad', entrada: privacidad, error: errorPrivacidad },
    ] as const).map(({ clave, texto, ruta, entrada, error }) => <div key={clave}>
      <label className="flex items-start gap-2.5 text-sm text-ink" htmlFor={`${id}-${clave}`}>
        <input {...entrada} id={`${id}-${clave}`} type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand"
          aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-${clave}-error` : undefined} />
        <span>{texto}, versión {paquete[clave].version}.</span>
      </label>
      <a href={`${ruta}?revision=${encodeURIComponent(paquete.revision)}`} target="_blank" rel="noreferrer"
        className="mt-1 inline-block font-semibold text-brand underline underline-offset-2">Leer {clave === 'terminos' ? 'términos y condiciones' : 'información de datos personales'}</a>
      {error && <p id={`${id}-${clave}-error`} role="alert" className="mt-1 text-sm text-danger">{error}</p>}
    </div>)}
  </fieldset>
}
