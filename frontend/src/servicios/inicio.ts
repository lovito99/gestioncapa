import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { modoDemoActivo } from '@/lib/aulaGrabadaDemo'
import type { Usuario } from '@/types/api'
import type { PanelInicio } from '@/types/inicio'

export function usePanelInicio(usuario: Usuario) {
  return useQuery({
    queryKey: ['inicio', usuario.id, usuario.rol],
    queryFn: async () => (await api.get<PanelInicio>('/inicio')).data,
    refetchInterval: usuario.rol === 'ADMIN' && !modoDemoActivo ? 30_000 : false,
  })
}
