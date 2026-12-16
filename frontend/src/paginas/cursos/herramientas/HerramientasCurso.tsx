import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { capacidades } from '@/lib/capacidades'
import type { DetalleCurso } from '@/servicios/cursos'

/** Accesos al foro (HU-25), al trabajo (HU-45) y a los intentos adicionales (HU-30) desde el curso. */
export function HerramientasCurso({ curso }: { curso: DetalleCurso }) {
  const { usuario } = useAuth()
  const gestion = usuario?.rol === 'ADMIN' || (usuario?.rol === 'INSTRUCTOR' && usuario.id === curso.instructorId)
  const participa = gestion || (usuario?.rol === 'AGREMIADO' && !!curso.inscrito && curso.accesoContenido !== false)
  const enlaces = [
    capacidades.foro && participa && curso.modalidad !== 'GRABADO' && { a: 'foro', texto: 'Foro de preguntas' },
    capacidades.trabajos && participa && { a: 'trabajo', texto: gestion ? 'Trabajo y calificaciones' : 'Mi trabajo del curso' },
    capacidades.intentoAdicional && gestion && { a: 'intentos', texto: 'Intentos adicionales' },
  ].filter(e => !!e)
  if (!enlaces.length) return null
  return <nav aria-label="Actividades del curso" className="flex flex-col gap-2 rounded-xl border border-line bg-white p-4">
    {enlaces.map(({ a, texto }) => <Link key={a} to={`/cursos/${curso.id}/${a}`}
      className="inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold text-brand ring-1 ring-brand ring-inset hover:bg-brand-soft">{texto}</Link>)}
  </nav>
}
