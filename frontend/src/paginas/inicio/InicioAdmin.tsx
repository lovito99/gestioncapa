import { Link } from 'react-router-dom'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { fechaHoraSesion } from '@/lib/formato'
import { ETIQUETA_MODALIDAD_SESION } from '@/paginas/cursos/formatoCurso'
import type { PanelInicio } from '@/types/inicio'
import { botonPrimario, botonSecundario, Encabezado, tarjetaInicio, tituloTarjeta } from './piezas'

type Datos = Extract<PanelInicio, { rol: 'ADMIN' }>

function Cifra({ etiqueta, total, to }: { etiqueta: string; total: number; to: string }) {
  return <section aria-label={etiqueta} className="flex min-w-0">
    <Link to={to} className="flex w-full flex-col gap-1 rounded-xl border border-line bg-white p-4 hover:border-brand focus-visible:outline-2 focus-visible:outline-brand">
      <span className="font-serif text-2xl font-bold text-brand tabular-nums">{total}</span>
      <span className="text-sm text-muted">{etiqueta}</span>
    </Link>
  </section>
}

function AvisoCupo({ datos }: { datos: Datos }) {
  const total = datos.cursosSinCupoMinimo?.length ?? datos.avisosCupo ?? 0
  if (!total) return null
  return <Link to="/admin/convocatorias" className="flex flex-col gap-1 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning hover:underline">
    <span className="font-semibold">{total === 1 ? '1 curso no llegó al cupo mínimo' : `${total} cursos no llegaron al cupo mínimo`}</span>
    {datos.cursosSinCupoMinimo?.length
      ? datos.cursosSinCupoMinimo.map((curso) => <span key={curso.cursoId}>«{curso.titulo}» tiene {curso.inscritos} de {curso.minimo} inscritos. Decide si se confirma, se posterga o se cancela.</span>)
      : <span>Decide si se confirma, se posterga o se cancela.</span>}
  </Link>
}

export function InicioAdmin({ datos, hoy }: { datos: Datos; hoy: string }) {
  return <>
    <Encabezado titulo="Panel del administrador" texto={`Resumen de hoy, ${hoy}.`} />
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Cifra etiqueta="Cursos activos" total={datos.cursos.total} to="/cursos" />
      <Cifra etiqueta="Inscripciones de hoy" total={datos.inscripcionesHoy.total} to="/admin/reportes" />
      <Cifra etiqueta="Pagos por verificar" total={datos.pagos.total} to="/admin/pagos" />
      <Cifra etiqueta="Próximas sesiones" total={datos.sesiones.total} to="/admin/clases" />
    </div>
    <AvisoCupo datos={datos} />
    <section aria-labelledby="titulo-sesiones-inicio" className={tarjetaInicio}>
      <h2 id="titulo-sesiones-inicio" className={tituloTarjeta}>Próximas sesiones programadas</h2>
      {datos.sesiones.total ? (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-130 text-left text-sm">
            <thead className="text-xs text-muted uppercase">
              <tr>{['Curso', 'Fecha y hora', 'Modalidad', 'Inscritos'].map((t) => <th key={t} className="px-3 py-2 font-medium">{t}</th>)}</tr>
            </thead>
            <tbody>{datos.sesiones.items.map((sesion) => <tr key={sesion.id} className="border-t border-line">
              <td className="px-3 py-2"><Link to={`/admin/clases/${sesion.id}`} className="text-ink hover:underline">{sesion.cursoTitulo ?? sesion.nombre}</Link>
                {sesion.cursoTitulo && <span className="block text-xs text-muted">{sesion.nombre}</span>}</td>
              <td className="px-3 py-2 whitespace-nowrap text-muted">{fechaHoraSesion(sesion.fecha, sesion.horaInicio)}</td>
              <td className="px-3 py-2">{sesion.modalidad ? <Etiqueta tono="marca">{ETIQUETA_MODALIDAD_SESION[sesion.modalidad]}</Etiqueta> : '—'}</td>
              <td className="px-3 py-2 whitespace-nowrap text-muted">{sesion.inscritos === undefined ? '—' : sesion.cupos ? `${sesion.inscritos} de ${sesion.cupos}` : sesion.inscritos}</td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : <p className="text-sm text-muted">No hay próximas sesiones.</p>}
    </section>
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
      <Link to="/admin/pagos" className={botonSecundario}>Revisar pagos</Link>
      <Link to="/admin/reportes" className={botonSecundario}>Ver reportes</Link>
      <Link to="/admin/notificaciones/correo" className={botonSecundario}>Correos con error</Link>
      <Link to="/admin/cursos/nuevo" className={botonPrimario}>Nuevo curso</Link>
    </div>
  </>
}
