import { Link } from 'react-router-dom'
import { rutaTextoLegal } from '@/lib/legal'

export function EnlaceTerminos({ version, className, otraPestana }: { version?: string; className?: string; otraPestana?: boolean }) {
  return <Link to={rutaTextoLegal('terminos', version)}
    className={className ?? 'font-semibold text-brand underline underline-offset-2'}
    target={otraPestana ? '_blank' : undefined} rel={otraPestana ? 'noreferrer' : undefined}>
    Términos y condiciones
  </Link>
}
