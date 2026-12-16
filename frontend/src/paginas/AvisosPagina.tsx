import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Pestanas } from '@/components/ui/Pestanas'
import { mensajeDeError } from '@/lib/api'
import { cn } from '@/lib/cn'
import { fechaCompleta, horaCorta } from '@/lib/formato'
import { avisos, type AvisoPlataforma } from '@/servicios/avisos'

/** HU-31 · Figma 14/12: «Avisos» con todos y sin leer. */
export function AvisosPagina() {
  const { usuario } = useAuth()
  const navegar = useNavigate()
  const cache = useQueryClient()
  const clave = ['avisos', usuario?.id]
  const consulta = useQuery({ queryKey: clave, queryFn: avisos.listar })
  const [filtro, filtrar] = useState<'todos' | 'sinLeer'>('todos')
  const leer = useMutation({ mutationFn: avisos.leer, onSettled: () => cache.invalidateQueries({ queryKey: clave }) })
  const sinLeer = consulta.data?.sinLeer ?? 0
  const visibles = consulta.data?.items.filter(a => filtro === 'todos' || !a.leido) ?? []
  const abrir = (aviso: AvisoPlataforma) => {
    if (!aviso.leido) leer.mutate(aviso.id)
    // Solo rutas internas: un aviso no puede sacar al usuario de la plataforma
    if (aviso.ruta.startsWith('/') && !aviso.ruta.startsWith('//')) navegar(aviso.ruta)
  }

  return <section className="mx-auto flex max-w-300 flex-col gap-4 px-4 py-6 wrap-anywhere sm:py-10">
    <header>
      <h1 className="font-serif text-2xl font-bold text-ink">Avisos</h1>
      <p className="mt-1 text-sm text-muted">{sinLeer ? `Tienes ${sinLeer} ${sinLeer === 1 ? 'aviso' : 'avisos'} sin leer.` : 'No tienes avisos sin leer.'}</p>
    </header>
    <Pestanas etiqueta="Filtro de avisos" valor={filtro} onCambiar={filtrar}
      opciones={[{ valor: 'todos', texto: 'Todos' }, { valor: 'sinLeer', texto: `Sin leer (${sinLeer})` }]} />
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar tus avisos.')} onReintentar={consulta.refetch} />
      : !visibles.length ? <p className="text-sm text-muted">No hay avisos para mostrar.</p>
      : <ul className="flex flex-col gap-3">{visibles.map(aviso => <li key={aviso.id}>
        <button type="button" onClick={() => abrir(aviso)} className={cn('block w-full rounded-xl border p-4 text-left text-sm hover:border-brand', aviso.leido ? 'border-line bg-white' : 'border-brand bg-brand-soft')}>
          <span className="block font-semibold text-ink">{!aviso.leido && <span aria-hidden>● </span>}{aviso.titulo}</span>
          <span className="block text-ink">{aviso.detalle}</span>
          <span className="block text-xs text-muted">{fechaCompleta(aviso.creadoEn)}, {horaCorta(aviso.creadoEn)} · {aviso.leido ? 'Leído' : 'No leído'}</span>
        </button>
      </li>)}</ul>}
  </section>
}
