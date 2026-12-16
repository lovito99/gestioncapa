import { Link } from 'react-router-dom'
import { EnlaceTerminos } from '@/components/layout/EnlaceTerminos'
import { rutaTextoLegal } from '@/lib/legal'

export function EnlacesLegales({ revision }: { revision?: string }) {
  return <nav aria-label="Documentos legales" className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
    <EnlaceTerminos version={revision} className="underline underline-offset-2" />
    <Link to={rutaTextoLegal('privacidad', revision)} className="underline underline-offset-2">Tratamiento de datos personales</Link>
  </nav>
}
