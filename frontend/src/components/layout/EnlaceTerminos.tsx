import { Link } from 'react-router-dom'

export function EnlaceTerminos({ version, className, otraPestana }: { version?: string; className?: string; otraPestana?: boolean }) {
  return <Link to={version ? `/terminos/${encodeURIComponent(version)}` : '/terminos'}
    className={className ?? 'font-semibold text-brand underline underline-offset-2'}
    target={otraPestana ? '_blank' : undefined} rel={otraPestana ? 'noreferrer' : undefined}>
    Términos y condiciones
  </Link>
}
