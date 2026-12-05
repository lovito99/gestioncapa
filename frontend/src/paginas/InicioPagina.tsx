import { ArrowRight, Award, BookOpen, CalendarDays, CreditCard, Users, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta, rangoHorario } from '@/lib/formato'
import { usePanelInicio } from '@/servicios/inicio'
import type { Usuario } from '@/types/api'
import type { BloqueInicio, PanelInicio, PagoInicio, SesionInicio } from '@/types/inicio'
import { soles } from './cursos/reglasCurso'

const titulos: Record<PanelInicio['rol'], string> = {
  AGREMIADO: 'Inicio del agremiado',
  INSTRUCTOR: 'Inicio del instructor',
  ADMIN: 'Inicio del administrador',
}

const estiloEnlace = 'rounded-sm font-semibold text-brand underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'

function Tarjeta({ titulo, icono: Icono, total, vacio, enlace, children }: {
  titulo: string; icono: LucideIcon; total: number; vacio: string;
  enlace: { to: string; texto: string }; children: ReactNode;
}) {
  const etiqueta = useId()
  return <section aria-labelledby={etiqueta} className="flex min-w-0 flex-col rounded-xl border border-line bg-white shadow-sm">
    <div className="flex items-center gap-3 border-b border-line-soft p-4 sm:p-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand"><Icono className="size-5" aria-hidden /></span>
      <h2 id={etiqueta} className="min-w-0 flex-1 text-base font-semibold text-ink">{titulo}</h2>
      <span className="font-semibold tabular-nums text-ink">{total}<span className="sr-only"> en total</span></span>
    </div>
    {total ? <ul className="divide-y divide-line-soft px-4 sm:px-5">{children}</ul> : <p className="p-4 text-sm text-muted sm:p-5">{vacio}</p>}
    <Link to={enlace.to} className={`${estiloEnlace} mx-4 mt-auto flex items-center gap-2 self-start py-4 text-sm sm:mx-5`}>
      {enlace.texto}<ArrowRight className="size-4" aria-hidden />
    </Link>
  </section>
}

function Fila({ children }: { children: ReactNode }) {
  return <li className="space-y-1 py-3 text-sm wrap-anywhere">{children}</li>
}

function DatosSesion({ sesion, to, label }: { sesion: SesionInicio; to: string; label?: string }) {
  return <>
    <Link className={estiloEnlace} to={to} aria-label={label}>{sesion.nombre}</Link>
    {sesion.cursoTitulo && <p className="text-muted">{sesion.cursoTitulo}</p>}
    <p className="text-muted"><time dateTime={sesion.fecha}>{fechaCompleta(sesion.fecha)}</time> · {rangoHorario(sesion.horaInicio, sesion.horaFin)}{sesion.lugar && ` · ${sesion.lugar}`}</p>
  </>
}

function Sesiones({ datos, admin }: { datos: BloqueInicio<SesionInicio>; admin: boolean }) {
  const clases = admin ? '/admin/clases' : '/participante/clases'
  return <Tarjeta titulo="Próximas sesiones" icono={CalendarDays} total={datos.total} vacio="No hay próximas sesiones."
    enlace={{ to: clases, texto: 'Ver todas las sesiones' }}>
    {datos.items.map(sesion => <Fila key={sesion.id}><DatosSesion sesion={sesion} to={`${clases}/${sesion.id}`} /></Fila>)}
  </Tarjeta>
}

function Pagos({ datos, admin }: { datos: BloqueInicio<PagoInicio>; admin: boolean }) {
  return <Tarjeta titulo={admin ? 'Pagos por verificar' : 'Pagos pendientes'} icono={CreditCard} total={datos.total}
    vacio={admin ? 'No hay transferencias por verificar.' : 'No tienes pagos pendientes.'}
    enlace={admin ? { to: '/admin/pagos', texto: 'Abrir bandeja de pagos' } : { to: '/participante/cursos', texto: 'Ver pagos en mis cursos' }}>
    {datos.items.map(pago => <Fila key={pago.id}>
      {admin ? <p className="font-medium text-ink">{pago.cursoTitulo}</p> :
        <Link className={estiloEnlace} to={`/cursos/${pago.cursoId}/pagar`}>{pago.cursoTitulo}</Link>}
      <p className="text-muted">{pago.concepto === 'CONSTANCIA' ? 'Constancia' : 'Curso'} · {soles(pago.importeCentimos / 100)}</p>
    </Fila>)}
  </Tarjeta>
}

function Panel({ datos }: { datos: PanelInicio }) {
  if (datos.rol === 'INSTRUCTOR') return <Tarjeta titulo="Sesiones de hoy" icono={CalendarDays} total={datos.sesiones.total}
    vacio="No tienes sesiones programadas para hoy." enlace={{ to: '/instructor/clases', texto: 'Ver mis clases' }}>
    {datos.sesiones.items.map(sesion => <Fila key={sesion.id}>
      <DatosSesion sesion={sesion} to={`/instructor/clases/${sesion.id}/asistencia`} label={`Ver asistencia de ${sesion.nombre}`} />
      <p className="pt-1 font-semibold text-ink">{sesion.inscritos} {sesion.inscritos === 1 ? 'inscrito' : 'inscritos'}</p>
      {sesion.participantes.length > 0 && <ul aria-label="Inscritos" className="grid list-disc gap-1 pl-5 text-muted sm:grid-cols-2">
        {sesion.participantes.map((nombre, posicion) => <li key={`${nombre}-${posicion}`}>{nombre}</li>)}
      </ul>}
      {sesion.inscritos > sesion.participantes.length && <p className="text-muted">Abre la sesión para consultar la lista completa.</p>}
    </Fila>)}
  </Tarjeta>

  const admin = datos.rol === 'ADMIN'
  return <div className="grid items-stretch gap-4 md:grid-cols-2 sm:gap-5">
    <Tarjeta titulo={admin ? 'Cursos activos' : 'Cursos en curso'} icono={BookOpen} total={datos.cursos.total}
      vacio={admin ? 'No hay cursos activos.' : 'No tienes cursos en curso.'}
      enlace={admin ? { to: '/cursos', texto: 'Gestionar cursos' } : { to: '/participante/cursos', texto: 'Ver mis cursos' }}>
      {datos.cursos.items.map(curso => <Fila key={curso.id}><Link className={estiloEnlace} to={`/cursos/${curso.id}`}>{curso.titulo}</Link></Fila>)}
    </Tarjeta>
    {admin && <Tarjeta titulo="Inscripciones de hoy" icono={Users} total={datos.inscripcionesHoy.total} vacio="Todavía no hay inscripciones hoy."
      enlace={{ to: '/admin/reportes', texto: 'Abrir reportes' }}>
      {datos.inscripcionesHoy.items.map(curso => <Fila key={curso.cursoId}>
        <div className="flex justify-between gap-3"><Link className={estiloEnlace} to={`/cursos/${curso.cursoId}`}>{curso.cursoTitulo}</Link>
          <span className="shrink-0 tabular-nums text-muted">{curso.total} {curso.total === 1 ? 'inscripción' : 'inscripciones'}</span></div>
      </Fila>)}
    </Tarjeta>}
    {!admin && <Sesiones datos={datos.sesiones} admin={false} />}
    <Pagos datos={datos.pagos} admin={admin} />
    {admin ? <Sesiones datos={datos.sesiones} admin /> :
      <Tarjeta titulo="Certificados nuevos" icono={Award} total={datos.certificados.total} vacio="No tienes certificados nuevos en los últimos 30 días."
        enlace={{ to: '/participante/certificados', texto: 'Ver mis certificados' }}>
        {datos.certificados.items.map(certificado => <Fila key={certificado.codigo}>
          <Link className={estiloEnlace} to={`/certificados/${encodeURIComponent(certificado.codigo)}`}>{certificado.cursoTitulo}</Link>
          <p className="text-muted">Emitido el {fechaCompleta(certificado.emitidoEn)}</p>
        </Fila>)}
      </Tarjeta>}
  </div>
}

function InicioDeUsuario({ usuario }: { usuario: Usuario }) {
  const consulta = usePanelInicio(usuario)
  return <div className="px-4 py-8 sm:px-10">
    <div className="mx-auto flex w-full max-w-300 flex-col gap-6 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-[-0.36px] text-ink sm:text-3xl">{titulos[usuario.rol]}</h1>
      {consulta.isPending ? <Cargando texto="Cargando tu panel…" /> : consulta.isError ?
        <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el panel.')} onReintentar={() => void consulta.refetch()} /> :
        <>
          {consulta.data.rol === 'ADMIN' && Boolean(consulta.data.avisosCupo) &&
            <Link to="/admin/convocatorias" className="rounded-xl border border-line bg-white p-4 font-semibold text-brand underline">
              {consulta.data.avisosCupo === 1 ? '1 aviso de cupo mínimo' : `${consulta.data.avisosCupo} avisos de cupo mínimo`}
            </Link>}
          <Panel datos={consulta.data} />
        </>}
    </div>
  </div>
}

export function InicioPagina() {
  const { usuario } = useAuth()
  return usuario ? <InicioDeUsuario usuario={usuario} /> : null
}
