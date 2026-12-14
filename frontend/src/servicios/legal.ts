import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { ConsentimientoLegal, PaqueteLegal } from '@/types/legal'

export function useTextosLegales(revision?: string | null) {
  return useQuery({
    queryKey: ['legal', revision ?? 'vigente'],
    queryFn: async ({ signal }) => (await api.get<PaqueteLegal>(revision
      ? `/legal/versiones/${encodeURIComponent(revision)}` : '/legal/vigente', { signal })).data,
    staleTime: 0, retry: false,
  })
}
export async function aceptarCondiciones(entrada: ConsentimientoLegal) {
  return (await api.post<{ revisionLegal: string; aceptadaEnLima: string }>('/auth/consentimientos', entrada)).data
}
