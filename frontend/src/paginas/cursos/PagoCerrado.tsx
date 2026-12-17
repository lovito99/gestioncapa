import { Link } from 'react-router-dom'
import { Boton } from '@/components/ui/Boton'
import { capacidades } from '@/lib/capacidades'
import { Aviso } from '@/components/ui/Aviso'
import { textoLimite } from '@/lib/plazoPago'
import type { DetalleCurso } from '@/servicios/cursos'

/** HU-60 · Quien no pagó a tiempo ve que perdió el cupo y cómo puede volver. */
export function PagoCerrado({ curso }: { curso: DetalleCurso }) {
  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 px-4 py-6 wrap-anywhere sm:py-10">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-serif text-2xl leading-8 font-bold text-ink">{curso.titulo}</h1>
        <span className="rounded-md bg-surface-3 px-2 py-0.5 text-xs font-medium text-muted">Pago cerrado</span>
      </div>
      <Aviso tipo="advertencia" titulo="El plazo para pagar terminó">
        Venció el {textoLimite(curso.plazoPago!.limite)} y tu cupo se liberó. Si el CPPP reabre el pago, podrás pagar aquí.
      </Aviso>
      {capacidades.cierreInscripciones && curso.inscripcionesCerradas && <InscripcionesCerradas curso={curso} />}
      <Link to="/catalogo" className="inline-flex h-12 items-center justify-center self-stretch rounded-lg border border-brand bg-white px-5 text-sm font-semibold text-brand hover:bg-brand-soft sm:h-10 sm:self-end">
        Ver otros cursos
      </Link>
    </div>
  )
}

export function InscripcionesCerradas({ curso }: { curso: DetalleCurso }) {
  const contacto = curso.instructorContacto
  return <section aria-label="Inscripción" className="flex flex-col gap-3 rounded-xl border border-line bg-white p-6">
    <Boton disabled className="h-12 w-full text-base">Inscribirme</Boton>
    <Aviso tipo="advertencia" titulo="Inscripciones cerradas: comunícate con el instructor">
      <span className="block">{curso.instructorNombre}</span>
      {contacto && <a className="block underline" href={`mailto:${contacto.correo}`}>{contacto.correo}</a>}
      {contacto?.celular && <a className="block underline" href={`tel:${contacto.celular}`}>{contacto.celular}</a>}
    </Aviso>
  </section>
}
