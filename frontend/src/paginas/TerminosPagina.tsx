import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { retornoConsentimiento } from '@/lib/consentimiento'

export function TerminosPagina() {
  const { version } = useParams()
  return <Navigate to={version ? `/terminos?${new URLSearchParams({ revision: version })}` : '/terminos'} replace />
}

export function ConsentimientoPagina() {
  const [consulta] = useSearchParams()
  return <Navigate to="/aceptar-condiciones" state={{ desde: retornoConsentimiento(consulta.get('desde')) }} replace />
}
