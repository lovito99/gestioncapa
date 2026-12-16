import { Link } from 'react-router-dom'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { capacidades } from '@/lib/capacidades'
import { hora12 } from '@/lib/formato'
import { ETIQUETA_MODALIDAD_SESION } from '@/paginas/cursos/formatoCurso'
import type { PanelInicio, SesionInstructor } from '@/types/inicio'
import { botonPrimario, botonSecundario, Encabezado, tarjetaInicio, tituloTarjeta } from './piezas'

type Datos = Extract<PanelInicio, { rol: 'INSTRUCTOR' }>
const inscritos = (total: number) => `${total} ${total === 1 ? 'inscrito' : 'inscritos'}`

function Sesion({ sesion }: { sesion: SesionInstructor }) {
  const detalle = [sesion.cursoTitulo ? sesion.nombre : null, sesion.lugar, sesion.modalidad && ETIQUETA_MODALIDAD_SESION[sesion.modalidad], inscritos(sesion.inscritos)]
  return <article className={tarjetaInicio}>
    <h2 className={tituloTarjeta}>{sesion.cursoTitulo ?? sesion.nombre} · {hora12(sesion.horaInicio)} – {hora12(sesion.horaFin)}</h2>
    <p className="text-sm text-muted">{detalle.filter(Boolean).join(' · ')}</p>
    {sesion.asistentes?.length ? (
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted uppercase">
            <tr><th className="px-3 py-2 font-medium">Inscrito</th><th className="px-3 py-2 font-medium">Especialidad</th><th className="px-3 py-2 font-medium">Asistencia</th></tr>
          </thead>
          <tbody>{sesion.asistentes.map((persona, i) => <tr key={`${persona.nombre}-${i}`} className="border-t border-line">
            <td className="px-3 py-2 text-ink">{persona.nombre}</td>
            <td className="px-3 py-2 text-muted">{persona.especialidad ?? '—'}</td>
            <td className="px-3 py-2"><Etiqueta tono={persona.presente ? 'exito' : 'neutro'}>{persona.presente ? 'Presente' : 'Pendiente'}</Etiqueta></td>
          </tr>)}</tbody>
        </table>
      </div>
    ) : sesion.participantes.length > 0 && (
      <ul aria-label="Inscritos" className="grid list-disc gap-1 pl-5 text-sm text-muted sm:grid-cols-2">
        {sesion.participantes.map((nombre, i) => <li key={`${nombre}-${i}`}>{nombre}</li>)}
      </ul>
    )}
    {sesion.inscritos > (sesion.asistentes?.length ?? sesion.participantes.length) && <p className="text-sm text-muted">Abre la sesión para consultar la lista completa.</p>}
    <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
      {sesion.cursoId && <Link to={`/instructor/cursos/${sesion.cursoId}/material`} aria-label={`Material del curso de ${sesion.nombre}`} className={botonSecundario}>Material del curso</Link>}
      <Link to={`/instructor/clases/${sesion.id}/asistencia`} aria-label={`Tomar asistencia de ${sesion.nombre}`} className={botonPrimario}>Tomar asistencia</Link>
    </div>
  </article>
}

export function InicioInstructor({ datos, nombre, hoy }: { datos: Datos; nombre: string; hoy: string }) {
  return <>
    <Encabezado titulo={`Hola, ${nombre}`} texto={`Tus sesiones de hoy, ${hoy}.`} />
    <section aria-label="Sesiones de hoy" className="flex flex-col gap-4">
      {datos.sesiones.total ? datos.sesiones.items.map((sesion) => <Sesion key={sesion.id} sesion={sesion} />)
        : <p className={`${tarjetaInicio} text-sm text-muted`}>No tienes sesiones programadas para hoy.</p>}
      <Link to="/instructor/clases" className="self-start text-sm font-semibold text-brand hover:underline">Ver mis clases</Link>
    </section>
    {datos.grabados?.map((curso) => <article key={curso.cursoId} className={tarjetaInicio}>
      <h2 className={tituloTarjeta}>{curso.titulo}</h2>
      <p className="text-sm text-muted">Grabado · a tu ritmo · {inscritos(curso.inscritos)}</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        {capacidades.datosAcademicos && <Link to={`/cursos/${curso.cursoId}/inscritos`} aria-label={`Ver inscritos de ${curso.titulo}`} className={botonSecundario}>Ver inscritos</Link>}
        <Link to={`/cursos/${curso.cursoId}`} aria-label={`Lecciones del curso ${curso.titulo}`} className={botonSecundario}>Lecciones del curso</Link>
      </div>
    </article>)}
  </>
}
