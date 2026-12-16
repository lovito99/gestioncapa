import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { programas } from '@/servicios/certificados'
import type { Curso } from '@/servicios/cursos'

export function ProgramasAdmin({ cursos }: { cursos: Curso[] }) {
  const cache = useQueryClient()
  const lista = useQuery({ queryKey: ['programas'], queryFn: programas.listar })
  const [nombre, cambiarNombre] = useState('')
  const [minimo, cambiarMinimo] = useState('')
  const [seleccion, seleccionar] = useState<string[]>([])
  const disponibles = cursos.filter(curso => curso.tipoCertificado === 'APROBACION')
  const horas = disponibles.reduce((total, curso) => total + (seleccion.includes(curso.id) ? curso.horasLectivas : 0), 0)
  const alta = useMutation({
    mutationFn: programas.crear,
    onSuccess: async () => {
      cambiarNombre('')
      cambiarMinimo('')
      seleccionar([])
      await cache.invalidateQueries({ queryKey: ['programas'] })
    },
  })
  return <details className="rounded-xl border border-line bg-white p-4 text-sm">
    <summary className="cursor-pointer font-semibold text-brand">Programas de especialización</summary>
    <p className="my-4 text-muted">Se exige el certificado de aprobación de cada curso y el mínimo de horas dentro de los 12 meses desde el inicio del primer curso. Se revisarán también las aprobaciones anteriores.</p>
    {disponibles.length < 2 ? <Alerta tipo="informacion">Necesitas al menos dos cursos con certificado de aprobación para crear un programa.</Alerta> :
      <form className="space-y-4" onChange={() => { if (!alta.isPending) alta.reset() }} onSubmit={evento => {
        evento.preventDefault()
        alta.mutate({ nombre: nombre.trim(), horasMinimas: Number(minimo), cursos: seleccion })
      }}>
        <fieldset disabled={alta.isPending} className="grid min-w-0 gap-4 sm:grid-cols-[1fr_10rem]">
          <Campo etiqueta="Nombre del programa" obligatorio>
            <Entrada value={nombre} onChange={evento => cambiarNombre(evento.target.value)} required maxLength={160} />
          </Campo>
          <Campo etiqueta="Horas mínimas" obligatorio>
            <Entrada type="number" step="any" min="0" value={minimo} onChange={evento => cambiarMinimo(evento.target.value)} required />
          </Campo>
          <fieldset className="min-w-0 sm:col-span-2">
            <legend className="mb-2 font-semibold">Cursos obligatorios (elige de 2 a 100)</legend>
            <div className="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {disponibles.map(curso => <label key={curso.id} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-surface-2">
                <input type="checkbox" className="size-4 shrink-0 accent-brand" checked={seleccion.includes(curso.id)}
                  onChange={evento => seleccionar(evento.target.checked ? [...seleccion, curso.id] : seleccion.filter(id => id !== curso.id))} />
                <span>{curso.titulo} · #{curso.id} · {curso.horasLectivas} h</span>
              </label>)}
            </div>
          </fieldset>
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite">{seleccion.length} cursos · {horas.toLocaleString('es-PE')} horas lectivas</p>
          <Boton type="submit" cargando={alta.isPending} disabled={!nombre.trim() || Number(minimo) <= 0 || seleccion.length < 2 || seleccion.length > 100}>Crear programa</Boton>
        </div>
        {alta.isError && <Alerta tipo="error">{mensajeDeError(alta.error, 'No pudimos crear el programa.')}</Alerta>}
        {alta.isSuccess && <Alerta tipo="exito">Programa creado. Se revisaron las aprobaciones existentes.</Alerta>}
      </form>}
    {lista.isPending ? <Cargando texto="Cargando programas…" /> : lista.isError ?
      <ErrorCarga mensaje="No pudimos cargar los programas." onReintentar={lista.refetch} /> :
      lista.data.map(programa => <section key={programa.id} className="mt-4 border-t border-line pt-3">
        <h3 className="font-semibold">{programa.nombre}</h3>
        <p className="text-muted">{programa.horasMinimas} horas mínimas · {programa.cursos.join(' · ')}</p>
      </section>)}
  </details>
}
