import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from '@/auth/useAuth'
import { grabaciones, type GrabacionesCurso } from '@/servicios/grabaciones'

export function useGrabaciones(cursoId: string, habilitada = true) {
  const usuarioId = useAuth().usuario?.id
  const cache = useQueryClient()
  const consulta = useQuery({
    queryKey: ['grabaciones', cursoId, usuarioId],
    queryFn: () => grabaciones.listar(cursoId),
    enabled: habilitada && !!usuarioId, retry: false, gcTime: 0, refetchOnWindowFocus: true,
  })
  const limite = consulta.data?.disponibles && consulta.data.venceEn
  // Retirar también el enlace y el reproductor si la pestaña sigue abierta al vencer.
  useEffect(() => {
    if (!limite) return
    const vence = Date.parse(limite)
    let temporizador: number
    function revisar() {
      const restante = vence - Date.now()
      if (restante > 0) {
        temporizador = window.setTimeout(revisar, Math.min(restante, 2147483647))
        return
      }
      cache.setQueryData<GrabacionesCurso>(['grabaciones', cursoId, usuarioId], anterior =>
        anterior && anterior.venceEn === limite ? { ...anterior, disponibles: false, grabaciones: [] } : anterior)
    }
    revisar()
    return () => window.clearTimeout(temporizador)
  }, [cache, cursoId, usuarioId, limite])
  return consulta
}
