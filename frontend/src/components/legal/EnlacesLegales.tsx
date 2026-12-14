import { Link } from 'react-router-dom'

export function EnlacesLegales() {
  return <nav aria-label="Documentos legales" className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
    <Link to="/terminos" className="underline underline-offset-2">Términos y condiciones</Link>
    <Link to="/privacidad" className="underline underline-offset-2">Tratamiento de datos personales</Link>
  </nav>
}
