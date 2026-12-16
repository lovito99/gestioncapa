import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { cupones } from '@/servicios/cupones'
import { soles } from './reglasCurso'

/** HU-48 · Paquetes en el catálogo del colegiado; cada uno abre su propia página. */
export function PaquetesCatalogo() {
  const { usuario } = useAuth()
  const consulta = useQuery({ queryKey: ['paquetes'], queryFn: cupones.paquetes, enabled: usuario?.rol === 'AGREMIADO', retry: false })
  if (usuario?.rol !== 'AGREMIADO' || !consulta.data?.length) return null

  return <section aria-labelledby="paquetes-titulo" className="space-y-3">
    <h2 id="paquetes-titulo" className="font-serif text-xl font-bold text-ink">Paquetes de cursos</h2>
    <ul className="grid gap-4 sm:grid-cols-2">{consulta.data.map(p => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4">
      <div>
        <p className="font-semibold text-ink">Paquete «{p.nombre}»</p>
        <p className="text-sm text-muted">{p.cursos.length} cursos · {soles(p.precio)}</p>
      </div>
      <Link to={`/paquetes/${p.id}`} className="inline-flex h-10 items-center rounded-lg px-5 text-sm font-semibold text-brand ring-1 ring-brand ring-inset hover:bg-brand-soft">Ver paquete</Link>
    </li>)}</ul>
  </section>
}
