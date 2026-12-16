import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { textoGrado } from '@/lib/academico'
import { mensajeDeError } from '@/lib/api'
import { inscritos, type PagoInscrito } from '@/servicios/inscritos'

const PAGOS: Record<PagoInscrito, { texto: string; tono: 'exito' | 'advertencia' | 'marca' | 'neutro' }> = {
  CONFIRMADO: { texto: 'Confirmado', tono: 'exito' },
  PENDIENTE: { texto: 'Pendiente', tono: 'advertencia' },
  EN_REVISION: { texto: 'En revisión', tono: 'marca' },
  NO_REQUIERE: { texto: 'No requiere', tono: 'neutro' },
}

export function InscritosCursoPagina() {
  const { id = '' } = useParams()
  const consulta = useQuery({ queryKey: ['curso', id, 'inscritos'], queryFn: () => inscritos.delCurso(id) })
  return <div className="mx-auto flex max-w-240 flex-col gap-4 px-4 py-6 wrap-anywhere sm:py-8">
    <EnlaceVolver to="/cursos">Volver a cursos</EnlaceVolver>
    {consulta.isPending ? <Cargando texto="Cargando inscritos…" /> : consulta.isError ?
      <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los inscritos.')} onReintentar={consulta.refetch} /> : <>
      <header className="flex flex-col gap-1">
        <h1 className="font-serif text-2xl font-bold text-ink">{consulta.data.curso.titulo}</h1>
        <p className="text-sm text-muted">{consulta.data.inscritos.length === 1 ? '1 inscrito' : `${consulta.data.inscritos.length} inscritos`}</p>
      </header>
      {consulta.data.inscritos.length === 0 ? <p className="text-sm text-muted">Aún no hay inscritos en este curso.</p> :
        <>
        {/* Celular (Figma): una tarjeta por persona */}
        <ul className="flex flex-col gap-3 md:hidden">{consulta.data.inscritos.map((persona) => <li key={persona.id} className="flex flex-col items-start gap-1.5 rounded-xl border border-line bg-white p-4 text-sm">
          <p className="text-base text-ink">{persona.nombre}</p>
          <p className="text-muted">Especialidad: {persona.especialidad ?? '—'}</p>
          <p className="text-muted">Grado académico: {persona.gradoAcademico ? textoGrado(persona.gradoAcademico) : '—'}</p>
          <Etiqueta tono={PAGOS[persona.pago].tono}>{PAGOS[persona.pago].texto}</Etiqueta>
        </li>)}</ul>
        <div className="hidden overflow-x-auto rounded-xl border border-line bg-white md:block">
          <table className="w-full min-w-140 text-left text-sm">
            <thead className="text-xs tracking-[0.6px] text-muted uppercase">
              <tr>{['Nombre', 'Especialidad', 'Grado académico', 'Pago'].map((t) => <th key={t} className="px-4 py-3 font-medium">{t}</th>)}</tr>
            </thead>
            <tbody>{consulta.data.inscritos.map((persona) => <tr key={persona.id} className="border-t border-line">
              <td className="px-4 py-3 text-ink">{persona.nombre}</td>
              <td className="px-4 py-3 text-muted">{persona.especialidad ?? '—'}</td>
              <td className="px-4 py-3 text-muted">{persona.gradoAcademico ? textoGrado(persona.gradoAcademico) : '—'}</td>
              <td className="px-4 py-3"><Etiqueta tono={PAGOS[persona.pago].tono}>{PAGOS[persona.pago].texto}</Etiqueta></td>
            </tr>)}</tbody>
          </table>
        </div>
        </>}
    </>}
  </div>
}
