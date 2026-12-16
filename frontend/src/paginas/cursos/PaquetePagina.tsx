import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { cupones } from '@/servicios/cupones'
import { soles } from './reglasCurso'

/** HU-48 · Figma 14/12: «Paquete de cursos». */
export function PaquetePagina() {
  const { id = '' } = useParams()
  const cache = useQueryClient()
  const consulta = useQuery({ queryKey: ['paquetes'], queryFn: cupones.paquetes })
  const comprar = useMutation({ mutationFn: () => cupones.comprarPaquete(id), onSuccess: () => cache.invalidateQueries({ queryKey: ['cursos'] }) })
  const paquete = consulta.data?.find(p => p.id === id)
  const porSeparado = paquete?.cursos.reduce((total, c) => total + c.costo, 0) ?? 0

  return <div className="mx-auto flex max-w-300 flex-col gap-4 px-4 py-8 wrap-anywhere sm:px-10">
    <EnlaceVolver to="/catalogo">Volver al catálogo</EnlaceVolver>
    {consulta.isPending ? <Cargando />
      : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el paquete.')} onReintentar={consulta.refetch} />
      : !paquete ? <Aviso tipo="advertencia" titulo="Este paquete ya no está disponible" />
      : <>
        <header>
          <h1 className="font-serif text-2xl font-bold text-ink">Paquete «{paquete.nombre}»</h1>
          <p className="mt-1 text-sm text-muted">Quedas inscrito en los {paquete.cursos.length} cursos.</p>
        </header>
        <section className="flex max-w-140 flex-col gap-3 rounded-xl border border-line bg-white p-5">
          <h2 className="font-serif text-xl font-bold text-ink">Incluye</h2>
          <ul className="flex flex-col gap-2 text-sm text-ink">{paquete.cursos.map(c => <li key={c.id} className="flex items-center gap-2">
            <Check className="size-4 shrink-0 text-success" aria-hidden />{c.titulo} · {soles(c.costo)}
          </li>)}</ul>
          <p className="text-sm text-muted">Precio por separado: {soles(porSeparado)}</p>
          <p className="font-serif text-xl font-bold text-ink">Precio del paquete: {soles(paquete.precio)}</p>
          {comprar.isSuccess && <Aviso tipo="exito" titulo="Quedaste inscrito">Revisa «Mis cursos» para ver los cursos y el pago pendiente.</Aviso>}
          {comprar.isError && <Aviso tipo="error" titulo="No pudimos comprar el paquete">{mensajeDeError(comprar.error, 'Intenta de nuevo.')}</Aviso>}
          <Boton className="self-end max-sm:self-stretch" cargando={comprar.isPending} disabled={comprar.isSuccess} onClick={() => comprar.mutate()}>Comprar paquete</Boton>
        </section>
      </>}
  </div>
}
