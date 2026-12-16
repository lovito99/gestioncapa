import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { CPPP } from '@/lib/cppp'
import type { DetalleCurso } from '@/servicios/cursos'
import { ETIQUETA_MODALIDAD } from './formatoCurso'
import { soles } from './reglasCurso'

export type MotivoBloqueo = 'previo' | 'noHabilitado' | 'verificacion'

const boton = 'inline-flex h-10 items-center rounded-lg px-5 text-sm font-semibold'
const principal = `${boton} bg-brand text-white hover:bg-brand-ink`
const secundario = `${boton} text-brand ring-1 ring-brand ring-inset hover:bg-brand-soft`

/** Figma 14/12: el curso previo, la habilitación y la verificación tienen su propia tarjeta. */
export function EstadoInscripcion({ curso, motivo }: { curso: DetalleCurso; motivo: MotivoBloqueo }) {
  const contenido: Record<MotivoBloqueo, { pagina: string; titulo: string; cuerpo: ReactNode; acciones: ReactNode }> = {
    previo: {
      pagina: curso.titulo,
      titulo: 'Todavía no puedes inscribirte',
      cuerpo: <Aviso tipo="advertencia" titulo={`Primero termina «${curso.cursoPrevio?.titulo}»`}>Es el curso previo requerido. Cuando lo completes podrás inscribirte aquí.</Aviso>,
      acciones: <><Link to="/catalogo" className={secundario}>Volver al catálogo</Link><Link to={`/cursos/${curso.cursoPrevio?.id}`} className={principal}>Ver el curso previo</Link></>,
    },
    noHabilitado: {
      pagina: curso.titulo,
      titulo: 'No pudimos completar tu inscripción',
      cuerpo: <Aviso tipo="error" titulo="Acércate al CPPP">Para inscribirte, acude a la oficina del Colegio de Profesores. Teléfonos: {CPPP.telefonos.join(' · ')}.</Aviso>,
      acciones: <Link to="/catalogo" className={principal}>Volver al catálogo</Link>,
    },
    verificacion: {
      pagina: 'Inscripción registrada',
      titulo: 'Falta verificar tu habilitación',
      cuerpo: <>
        <div><Etiqueta tono="advertencia">Pendiente de verificación</Etiqueta></div>
        <p className="text-sm text-ink">No pudimos consultar la base de afiliados en este momento. Un administrador revisará tu inscripción y te avisaremos.</p>
      </>,
      acciones: <Link to="/participante/cursos" className={principal}>Ir a mis cursos</Link>,
    },
  }
  const { pagina, titulo, cuerpo, acciones } = contenido[motivo]
  return (
    <div className="mx-auto flex max-w-300 flex-col gap-4 px-4 py-8 wrap-anywhere sm:px-10">
      <EnlaceVolver to="/catalogo">Volver al catálogo</EnlaceVolver>
      <header>
        <h1 className="font-serif text-2xl font-bold text-ink">{pagina}</h1>
        <p className="mt-1 text-sm text-muted">{motivo === 'verificacion' ? curso.titulo
          : [`${curso.horasLectivas} horas`, ETIQUETA_MODALIDAD[curso.modalidad], curso.costo > 0 ? soles(curso.miPrecio?.importe ?? curso.costo) : 'Gratuito'].join(' · ')}</p>
      </header>
      <section className="flex max-w-140 flex-col gap-3 rounded-xl border border-line bg-white p-5">
        <h2 className="font-serif text-xl font-bold text-ink">{titulo}</h2>
        {cuerpo}
        <div className="flex flex-wrap justify-end gap-3">{acciones}</div>
      </section>
    </div>
  )
}
