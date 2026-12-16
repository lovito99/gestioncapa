import { Bell } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { avisos } from '@/servicios/avisos'

/** HU-31 · Campana del encabezado con los avisos sin leer; abre la página de avisos. */
export function Campana() {
  const { usuario } = useAuth()
  const consulta = useQuery({ queryKey: ['avisos', usuario?.id], queryFn: avisos.listar, refetchInterval: 60000, retry: false })
  const sinLeer = consulta.data?.sinLeer ?? 0

  return <Link to="/avisos" aria-label={sinLeer ? `Avisos: ${sinLeer} sin leer` : 'Avisos'}
    className="relative flex size-10 items-center justify-center rounded-lg text-brand hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-brand">
    <Bell className="size-5" aria-hidden />
    {sinLeer > 0 && <span aria-hidden className="absolute top-1 right-1 min-w-4 rounded-full bg-danger px-1 text-center text-[11px] leading-4 font-semibold text-white">{sinLeer}</span>}
  </Link>
}
