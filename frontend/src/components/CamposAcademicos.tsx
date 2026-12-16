import type { FieldErrors, FieldValues, Path, UseFormRegister } from 'react-hook-form'
import { Campo } from '@/components/ui/Campo'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { GRADOS, type DatosAcademicos } from '@/lib/academico'
import { cn } from '@/lib/cn'

/** HU-59: grado, especialidad y título; los comparten el registro y «Mi perfil». */
export function CamposAcademicos<T extends FieldValues & Partial<DatosAcademicos>>({ registrar, tieneTitulo, errores, className }: {
  registrar: UseFormRegister<T>
  tieneTitulo: boolean
  errores: FieldErrors<T>
  className?: string
}) {
  const error = (campo: keyof DatosAcademicos) => (errores as FieldErrors<DatosAcademicos>)[campo]?.message
  const estado = (campo: keyof DatosAcademicos) => (error(campo) ? 'error' : 'normal')
  const campo = (nombre: keyof DatosAcademicos) => registrar(nombre as Path<T>)

  return (
    <fieldset className={cn('flex min-w-0 flex-col gap-4', className)}>
      <legend className="mb-3 text-base font-semibold text-ink">Datos académicos</legend>
      <Campo etiqueta="Grado académico" obligatorio error={error('gradoAcademico')}>
        <Selector estado={estado('gradoAcademico')} {...campo('gradoAcademico')}>
          <option value="">Elige tu grado</option>
          {GRADOS.map(grado => <option key={grado.valor} value={grado.valor}>{grado.texto}</option>)}
        </Selector>
      </Campo>
      <Campo etiqueta="Especialidad" obligatorio error={error('especialidad')}>
        <Entrada maxLength={100} placeholder="Ej.: Educación primaria" estado={estado('especialidad')} {...campo('especialidad')} />
      </Campo>
      <label className="flex items-center gap-2.5 text-sm text-ink">
        <input type="checkbox" className="size-4 shrink-0 accent-brand" {...campo('tieneTitulo')} />
        <span>Tengo título profesional</span>
      </label>
      {tieneTitulo && (
        <Campo etiqueta="Número de título" obligatorio error={error('numeroTitulo')}>
          <Entrada maxLength={30} placeholder="Ej.: 012345-P" estado={estado('numeroTitulo')} {...campo('numeroTitulo')} />
        </Campo>
      )}
    </fieldset>
  )
}
