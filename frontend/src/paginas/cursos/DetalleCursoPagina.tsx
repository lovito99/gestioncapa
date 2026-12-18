import { Award, Calendar, Clock, UserRound, Users } from 'lucide-react'
import { useState } from 'react'
import { EnlacesLegales } from '@/components/legal/EnlacesLegales'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { capacidades } from '@/lib/capacidades'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { EtiquetaEstadoCurso } from '@/components/ui/Etiqueta'
import { esApiError, mensajeDeError } from '@/lib/api'
import { cursoTieneAulaDemo, modoDemoActivo } from '@/lib/aulaGrabadaDemo'
import { useGrabaciones } from '@/paginas/grabaciones/useGrabaciones'
import { MenuDescarga } from '@/paginas/asistenciaSesion/MenuDescarga'
import { asistenciaSesion } from '@/servicios/asistenciaSesion'
import { cursos, type DetalleCurso } from '@/servicios/cursos'
import { BotonCompartir } from './CompartirCurso'
import { VerificacionesCurso } from './VerificacionesCurso'
import { ConfirmarInscripcion } from './ConfirmarInscripcion'
import { cuposCurso, fechasCurso } from './formatoCurso'
import { PagoCurso } from './PagoCurso'
import { InscripcionesCerradas, PagoCerrado } from './PagoCerrado'
import { perdioElCupo, proximaConsultaPlazo, textoLimite } from '@/lib/plazoPago'
import { EtiquetaCategoria, EtiquetaCobro, EtiquetaModalidad, FilaDato, PortadaCurso, PreciosCurso } from './piezasCurso'
import { modalidadCobroDe, precioPara, soles, textoPlazo } from './reglasCurso'
import { SesionesCurso } from './SesionesCurso'
import { SesionesDetalle } from './SesionesDetalle'
import { TrabajoFinal } from './TrabajoFinal'
import { CursoPrevio } from './CursoPrevio'
import { useAvanceRequisitos } from '@/servicios/requisitosCurso'
import { AvanceRequisitos } from './AvanceRequisitos'
import { MiConvocatoria } from './MiConvocatoria'

import { ModuloMaterial } from './ModuloMaterial'

export function DetalleCursoPagina() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const cache = useQueryClient()
  const navegar = useNavigate()
  const [confirmando, cambiarConfirmando] = useState(false)
  const consulta = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id),
    refetchInterval: consulta => {
      const reserva = consulta.state.data?.miInscripcion
      if (reserva?.estadoEntrega === 'RETENIDA' && reserva.estadoFinanciero === 'PAGADO') return 3000
      const curso = consulta.state.data
      const pago = proximaConsultaPlazo(curso)
      const cierre = curso?.cierreInscripciones && !curso.inscripcionesCerradas ? Date.parse(curso.cierreInscripciones) - Date.now() : 0
      return cierre > 0 ? Math.min(cierre + 100, pago || 2147483647) : pago
    } })
  const inscripcion = useMutation({ mutationFn: () => cursos.inscribirme(id, consulta.data?.versionCobro, consulta.data?.miPrecio?.tipo), onSuccess: async (resultado) => {
    void cache.invalidateQueries({ queryKey: ['avisos'] })
    await Promise.all([cache.invalidateQueries({ queryKey: ['curso', id] }), cache.invalidateQueries({ queryKey: ['cursos'] }), cache.invalidateQueries({ queryKey: ['historial'] }), cache.invalidateQueries({ queryKey: ['participante', 'clases'] })])
    cambiarConfirmando(false)
    if (resultado.estado === 'PENDIENTE_VERIFICACION') toast.info('Inscripción pendiente de verificación.')
    else if (resultado.estado === 'PENDIENTE_PAGO') navegar(`/cursos/${id}/pagar`)
    else toast.success('Inscripción confirmada. Ya puedes ver el curso.')
  }, onError: async () => { await Promise.all([cache.invalidateQueries({ queryKey: ['requisitosCurso', id] }), cache.invalidateQueries({ queryKey: ['curso', id] }), cache.invalidateQueries({ queryKey: ['cursos'] })]) } })
  const publicar = useMutation({ mutationFn: () => cursos.publicar(id), onSuccess: async () => { await Promise.all([cache.invalidateQueries({ queryKey: ['curso', id] }), cache.invalidateQueries({ queryKey: ['cursos'] })]) } })
  const ficha = consulta.data
  const verGrabaciones = capacidades.grabaciones && !!ficha && ficha.modalidad !== 'GRABADO' && ficha.estado !== 'BORRADOR'
    && ficha.estadoConvocatoria !== 'CANCELADA' && ficha.estadoConvocatoria !== 'POSTERGADA'
    && (usuario?.rol === 'ADMIN' || usuario?.rol === 'INSTRUCTOR' || (ficha.inscrito === true && ficha.accesoContenido !== false
      && (ficha.estadoInscripcion === 'EN_CURSO' || ficha.estadoInscripcion === 'TERMINADO')))
  const videos = useGrabaciones(id, verGrabaciones && usuario?.rol === 'AGREMIADO')
  if (consulta.isPending) return <Cargando texto="Cargando curso…" />
  // Curso ajeno (instructor no asignado, borrador): la ficha pública sí está disponible.
  if (esApiError(consulta.error, 'SIN_PERMISO')) return <Navigate to={`/capacitaciones/${id}`} replace />
  if (consulta.isError) return <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el curso.')} onReintentar={consulta.refetch} />
  const curso = consulta.data
  if (usuario?.rol === 'AGREMIADO' && perdioElCupo(curso)) return <PagoCerrado curso={curso} />
  const gestion = usuario?.rol === 'ADMIN' || usuario?.rol === 'INSTRUCTOR'
  const agremiado = usuario?.rol === 'AGREMIADO'
  const suspendido = curso.estadoConvocatoria === 'POSTERGADA' || curso.estadoConvocatoria === 'CANCELADA'
  const aulaDemo = cursoTieneAulaDemo(id) && curso.modalidad === 'GRABADO'
  const grabado = curso.modalidad === 'GRABADO'
  const inscripcionVigente = curso.estadoInscripcion === 'EN_CURSO' || curso.estadoInscripcion === 'TERMINADO'
  const puedeAgregar = usuario?.rol === 'INSTRUCTOR' && usuario.id === curso.instructorId
  const sesiones = curso.sesiones.filter(s => s.estado === 'PROGRAMADA')

  return <div className="mx-auto flex max-w-300 flex-col gap-4 px-4 pt-4 pb-8 wrap-anywhere sm:px-10 sm:pt-10">
    <EnlaceVolver to={gestion ? '/cursos' : '/catalogo'}>{gestion ? 'Volver a mis cursos' : 'Volver al catálogo'}</EnlaceVolver>
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-col gap-5">
        <PortadaCurso curso={curso} className="rounded-xl" />
        <div className="flex flex-wrap gap-2">
          <EtiquetaModalidad modalidad={curso.modalidad} />
          <EtiquetaCobro curso={curso} />
          <EtiquetaCategoria categoria={curso.categoria} />
          {gestion && <EtiquetaEstadoCurso estado={curso.estado} />}
        </div>
        <div className="flex items-start gap-3">
          <h1 className="min-w-0 flex-1 font-serif text-2xl leading-8 font-bold text-ink">{curso.titulo}</h1>
          {curso.estado === 'PUBLICADO' && <>
            <span className="sm:hidden"><BotonCompartir curso={curso} grande /></span>
            <span className="hidden sm:inline-flex"><BotonCompartir curso={curso} conTexto /></span>
          </>}
        </div>
        {curso.descripcion && <p className="text-base leading-6 whitespace-pre-wrap text-muted">{curso.descripcion}</p>}
        <dl className="flex flex-col gap-2.5 rounded-xl border border-line bg-white p-5">
          <FilaDato icono={UserRound} etiqueta="Instructor">{curso.instructorNombre}</FilaDato>
          <FilaDato icono={Calendar} etiqueta="Fechas">{fechasCurso(curso)}</FilaDato>
          <FilaDato icono={Clock} etiqueta="Horas">{curso.horasLectivas} horas lectivas</FilaDato>
          <FilaDato icono={Users} etiqueta="Cupos" alerta={curso.cuposDisponibles === 0}>{cuposCurso(curso)}</FilaDato>
          <FilaDato icono={Award} etiqueta="Certificado">
            {aulaDemo ? 'Constancia de demostración al completar los módulos' : <>
              {curso.tipoCertificado === 'APROBACION' ? `Certificado de aprobación · nota mínima ${curso.notaMinima}` : 'Constancia de participación'}
              {grabado ? curso.requisitosConfigurados ? ` · video visto ${curso.requisitoAsistencia} %` : ' · Lecciones y cuestionario de salida' : ` · asistencia mínima ${curso.requisitoAsistencia} %`}
            </>}
          </FilaDato>
        </dl>
        {!grabado && capacidades.asistenciaSesion && (usuario?.rol === 'ADMIN' || puedeAgregar) &&
          <MenuDescarga que="Planilla" nombre={`planilla-${id}`} descargar={formato => asistenciaSesion.descargarPlanilla(id, formato)}
            sinDatos={sesiones.length === 0 ? 'No hay sesiones programadas para descargar la planilla.' : undefined} />}
        {verGrabaciones && <Link to={`/cursos/${id}/grabaciones`}
          className="inline-flex min-h-10 w-fit items-center rounded-lg border border-brand px-4 text-sm font-semibold text-brand hover:bg-brand-soft">
          Grabaciones
        </Link>}
        {!grabado && <SesionesDetalle sesiones={sesiones}
          grabaciones={verGrabaciones && agremiado && videos.isSuccess && videos.data.disponibles ? videos.data.grabaciones : []}
          usuarioForo={!modoDemoActivo && curso.accesoContenido && curso.estado !== 'BORRADOR' ? usuario?.id : undefined}
          gestion={(usuario?.rol === 'ADMIN' || puedeAgregar) && curso.estado !== 'CERRADO' && curso.estadoConvocatoria !== 'CANCELADA'} />}
        {!modoDemoActivo && !suspendido && curso.requisitosConfigurados && (puedeAgregar || (agremiado && inscripcionVigente && curso.accesoContenido !== false)) &&
          <TrabajoFinal key={`trabajo-${id}-${usuario.id}`} cursoId={id} usuarioId={usuario.id} docente={puedeAgregar} cerrado={curso.estado === 'CERRADO'} />}
        {agremiado && curso.inscrito && !suspendido && <AvanceRequisitos cursoId={id} usuarioId={usuario.id} mostrarError={curso.requisitosConfigurados ?? false} />}
        {agremiado && suspendido && (curso.tuvoInscripcion ? <MiConvocatoria cursoId={id} usuarioId={usuario.id} /> :
          <Aviso tipo="advertencia" titulo={curso.estadoConvocatoria === 'CANCELADA' ? 'Curso cancelado' : 'Curso postergado'} />)}
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-32">
        {usuario?.rol === 'ADMIN' && !modoDemoActivo && <VerificacionesCurso key={id} cursoId={id} />}
        {agremiado && curso.estadoRevision === 'RECHAZADA' && !curso.impedimentoInscripcion && <Aviso tipo="advertencia" titulo="No pudimos completar tu inscripción">Acude al CPPP.</Aviso>}
        {agremiado && curso.estadoRevision === 'RECONFIRMAR' && <Aviso titulo="Inscripción sin completar">Revisa las condiciones y la disponibilidad antes de volver a inscribirte.</Aviso>}
        {agremiado && curso.estado === 'PUBLICADO' && !suspendido && <TarjetaInscripcion usuarioId={usuario.id} curso={curso} aulaDemo={aulaDemo} alInscribirme={() => { inscripcion.reset(); cambiarConfirmando(true) }} />}
        {agremiado && curso.estado === 'CERRADO' && inscripcionVigente && curso.accesoContenido !== false && !modoDemoActivo &&
          <EnlaceEvaluaciones curso={curso} />}
        {puedeAgregar && curso.estado !== 'CERRADO' && !modoDemoActivo && <Link to={`/instructor/cursos/${id}/contenido`}
          className="inline-flex h-12 items-center justify-center rounded-lg border border-brand bg-white px-5 text-base font-semibold text-brand hover:bg-brand-soft">Configurar contenido</Link>}
        {puedeAgregar && !modoDemoActivo && <Link to={`/instructor/cursos/${id}/requisitos`}
          className="inline-flex min-h-12 items-center justify-center rounded-lg border border-brand bg-white px-5 text-base font-semibold text-brand hover:bg-brand-soft">Configurar requisitos</Link>}
        {puedeAgregar && curso.estado !== 'CERRADO' && !modoDemoActivo && <Link to={`/instructor/cursos/${id}/evaluaciones`}
          className="inline-flex h-12 items-center justify-center rounded-lg border border-brand bg-white px-5 text-base font-semibold text-brand hover:bg-brand-soft">Gestionar evaluaciones</Link>}
        {usuario?.rol === 'ADMIN' && <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-6">
          <p className="text-xs leading-4 font-semibold text-brand">Gestión del curso</p>
          <PreciosCurso curso={curso} />
          {curso.modalidad !== 'GRABADO' && !modoDemoActivo && <Link to={`/admin/cursos/${id}/convocatoria`}
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-brand bg-white px-5 text-base font-semibold text-brand hover:bg-brand-soft">Gestionar convocatoria</Link>}
          {curso.estado === 'BORRADOR' && <Boton cargando={publicar.isPending} onClick={() => publicar.mutate()} className="h-12 w-full text-base">Publicar en catálogo</Boton>}
          {aulaDemo ? <p className="text-sm text-muted">El programa y la gratuidad son fijos en este curso de demostración.</p> : <Link to={`/admin/cursos/${curso.id}/editar`} className="inline-flex h-12 items-center justify-center rounded-lg border border-brand bg-white px-5 text-base font-semibold text-brand hover:bg-brand-soft">Editar curso</Link>}
          {!modoDemoActivo && <Link to={`/admin/cursos/${id}/contenido`}
            className="inline-flex h-12 items-center justify-center rounded-lg border border-brand bg-white px-5 text-base font-semibold text-brand hover:bg-brand-soft">Configurar contenido</Link>}
          {curso.estado !== 'CERRADO' && !modoDemoActivo && <Link to={`/admin/cursos/${curso.id}/evaluaciones/configuracion`}
            className="inline-flex h-12 items-center justify-center rounded-lg border border-brand bg-white px-5 text-base font-semibold text-brand hover:bg-brand-soft">Configurar evaluaciones</Link>}
          {curso.estado === 'PUBLICADO' && grabado && (curso.tipoCertificado === 'APROBACION' || curso.requisitosConfigurados) && !modoDemoActivo &&
            <Link to={`/admin/cursos/${curso.id}/certificados`} className="inline-flex h-12 items-center justify-center rounded-lg border border-brand bg-white px-5 text-base font-semibold text-brand hover:bg-brand-soft">Evaluar inscritos</Link>}
          {publicar.isError && <p role="alert" className="text-sm text-danger">{mensajeDeError(publicar.error, 'No pudimos publicar el curso.')}</p>}
        </div>}
        {usuario?.rol === 'ADMIN' && curso.estado !== 'CERRADO' && <CursoPrevio key={`previo-${id}`} cursoId={id} />}
        <EnlacesLegales />
      </aside>
    </div>

    <ConfirmarInscripcion key={`${curso.id}:${curso.impedimentoInscripcion?.codigo}:${curso.versionCobro}:${curso.miPrecio?.tipo}:${curso.miPrecio?.importe}`}
      curso={curso} abierto={confirmando && !curso.inscripcionesCerradas} onCerrar={() => cambiarConfirmando(false)} onConfirmar={() => inscripcion.mutate()}
      confirmando={inscripcion.isPending} error={inscripcion.isError ? mensajeDeError(inscripcion.error, 'No pudimos registrar tu inscripción.') : undefined} />

    {curso.miInscripcion && agremiado && curso.miInscripcion.estadoEntrega === 'RETENIDA' && <Aviso tipo="advertencia" titulo={curso.miInscripcion.estadoFinanciero === 'PAGADO' ? 'Pago confirmado' : 'Constancia retenida'}>
      {curso.miInscripcion.estadoFinanciero === 'PAGADO' ? 'Estamos preparando tu constancia.' : 'Cumples los requisitos académicos y falta confirmar el pago de la constancia.'}
    </Aviso>}
    {agremiado && curso.miInscripcion?.pagoId && curso.estadoInscripcion !== 'PENDIENTE_PAGO' && <PagoCurso pagoId={curso.miInscripcion.pagoId} />}
    {/* La asistencia, los requisitos y el material son para quien gestiona el curso o ya está inscrito */}
    {capacidades.inscripcionTardia && (puedeAgregar || usuario?.rol === 'ADMIN') && curso.inscripcionesCerradas && curso.estado === 'PUBLICADO' &&
      <Link to={`/${usuario?.rol === 'ADMIN' ? 'admin' : 'instructor'}/cursos/${id}/inscripcion-tardia`} className="w-fit text-sm font-semibold text-brand underline">Inscripción tardía</Link>}
    {!grabado && (gestion || curso.inscrito) && <SesionesCurso curso={curso} administrador={usuario?.rol === 'ADMIN' && curso.estado !== 'CERRADO'} participante={agremiado} sinLista />}
    {puedeAgregar && grabado &&
      <Link to={`/${usuario?.rol === 'ADMIN' ? 'admin' : 'instructor'}/cursos/${id}/lecciones`} className="w-fit text-sm font-semibold text-brand underline">Lecciones del curso grabado</Link>}
    {(gestion || (curso.inscrito && curso.accesoContenido !== false && !aulaDemo)) && <>
      <h2 className="font-serif text-xl leading-7 font-bold text-ink">{puedeAgregar ? 'Material del curso' : 'Módulos y material'}</h2>
      <ol className="space-y-4">{curso.modulos.map(modulo => <ModuloMaterial key={modulo.id} cursoId={id} modulo={modulo} puedeAgregar={puedeAgregar} />)}</ol>
    </>}
  </div>
}

function EnlaceEvaluaciones({ curso }: { curso: DetalleCurso }) {
  const grabado = curso.modalidad === 'GRABADO'
  return <Link to={`/cursos/${curso.id}/${grabado ? 'aula' : 'evaluaciones'}`}
    className="inline-flex h-12 items-center justify-center rounded-lg bg-brand px-5 text-base font-semibold text-white hover:bg-brand-ink">
    {grabado ? 'Abrir aula grabada' : 'Ver contenido y evaluaciones'}
  </Link>
}

/** S3 4.1 · Tarjeta «Tu precio» con el aviso del cobro y el botón «Inscribirme». */
function TarjetaInscripcion({ curso, usuarioId, aulaDemo, alInscribirme }: { curso: DetalleCurso; usuarioId: string; aulaDemo: boolean; alInscribirme: () => void }) {
  const requisitos = useAvanceRequisitos(curso.id, curso.inscrito ? '' : usuarioId)
  if (capacidades.cierreInscripciones && curso.inscripcionesCerradas && !curso.inscrito) {
    return <InscripcionesCerradas curso={curso} />
  }
  if (!curso.inscrito) {
    if (requisitos.isPending) return <Cargando texto="Consultando requisitos…" />
    if (requisitos.isError) return <ErrorCarga mensaje="No pudimos consultar los requisitos." onReintentar={requisitos.refetch} />
    const { previo } = requisitos.data
    if (previo && !previo.completado) return <Aviso tipo="advertencia" titulo="Curso previo pendiente">
      Completa <Link className="font-semibold underline" to={`/cursos/${previo.id}`}>{previo.titulo}</Link> para inscribirte.
    </Aviso>
  }
  if (curso.estadoRevision === 'PENDIENTE') return <Aviso tipo="advertencia" titulo="Inscripción pendiente de verificación">
    El administrador revisará tu solicitud con el CPPP. Aún no tienes un cupo reservado ni pagos por realizar. Vuelve a esta página para ver el resultado.
  </Aviso>
  if (curso.impedimentoInscripcion?.codigo === 'PADRON_NO_DISPONIBLE' && !curso.inscrito) return <section aria-label="Inscripción" className="flex flex-col gap-3">
    <Aviso tipo="advertencia" titulo="No pudimos consultar el padrón">{curso.impedimentoInscripcion.mensaje}</Aviso>
    <Boton onClick={alInscribirme} disabled={curso.cuposDisponibles === 0}>{curso.cuposDisponibles === 0 ? 'Sin cupos' : 'Solicitar verificación'}</Boton>
  </section>
  if (curso.impedimentoInscripcion && !curso.inscrito) return <section aria-label="Inscripción">
    <Aviso tipo="advertencia" titulo="Inscripción no disponible">{curso.impedimentoInscripcion.mensaje}</Aviso>
  </section>
  const cobro = modalidadCobroDe(curso)
  const precio = precioPara(curso)
  const pendiente = curso.estadoInscripcion === 'PENDIENTE_PAGO'
  const sinCupos = curso.cuposDisponibles === 0
  const plazo = curso.plazoPagoMinutos ? textoPlazo(curso.plazoPagoMinutos) : 'unos días'
  const limite = cobro === 'PREVIO' && curso.modalidad !== 'GRABADO' ? curso.plazoPago : null
  const enRevision = pendiente && curso.miInscripcion?.transferenciaEnRevision
  const vencimiento = pendiente ? curso.miInscripcion?.venceEn ?? limite?.limite : limite?.limite
  const cerrado = !!limite?.cerrado && !curso.inscrito
  return <section aria-label="Inscripción" className="flex flex-col gap-3.5 rounded-xl border border-line bg-white p-6">
    {cobro === 'GRATUITO' ? <>
      <p className="text-xs leading-4 font-semibold text-brand">Precio</p>
      <p className="font-serif text-[28px] leading-9 font-bold text-success">Gratuito</p>
    </> : <>
      <p className="text-xs leading-4 font-semibold text-brand">{cobro === 'CERTIFICADO' ? 'Tu constancia' : 'Tu precio'}</p>
      <p className="flex flex-wrap items-end gap-x-2">
        <span className="font-serif text-[28px] leading-9 font-bold text-ink">{soles(precio.importe)}</span>
        {precio.tipo && <span className="text-sm leading-5 text-muted">{precio.tipo === 'COLEGIADO' ? 'precio de colegiado' : 'precio general'}</span>}
      </p>
      {precio.otro !== precio.importe && <p className="text-xs leading-4 text-muted">{precio.tipo === 'COLEGIADO' ? 'Precio general' : 'Precio de colegiado'}: {soles(precio.otro)}</p>}
    </>}
    {vencimiento && !limite?.cerrado && !enRevision && (!curso.inscrito || pendiente) && <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm leading-5 text-warning">Paga antes del {textoLimite(vencimiento)}</p>}
    {cerrado ? (
      <Aviso tipo="advertencia" titulo="Pago cerrado">El plazo para pagar este curso venció el {textoLimite(limite!.limite)} Si el CPPP lo reabre, podrás inscribirte.</Aviso>
    ) : curso.estadoInscripcion === 'PENDIENTE_VERIFICACION' ? (
      <Aviso tipo="advertencia" titulo="Inscripción pendiente de verificación">No pudimos consultar la base de afiliados. El CPPP revisará tu inscripción y verás el resultado aquí.</Aviso>
    ) : enRevision ? (
      <Aviso titulo="Transferencia en revisión">Tu cupo sigue reservado. Te avisaremos por correo cuando se confirme el pago.</Aviso>
    ) : curso.inscrito ? (
      pendiente ? <>
        <Aviso tipo="advertencia" titulo="Inscripción pendiente de pago">Tu cupo está reservado. Paga antes de que venza el plazo para acceder al curso.</Aviso>
        <Link to={`/cursos/${curso.id}/pagar`} className="inline-flex h-12 items-center justify-center rounded-lg bg-brand px-5 text-base font-semibold text-white hover:bg-brand-ink">Ir a pagar</Link>
      </> : <>
        <Aviso tipo="exito" titulo="Ya estás inscrito(a)">{curso.modalidad === 'GRABADO'
          ? 'Entra al aula para empezar o retomar tus actividades.' : 'Revisa las sesiones y el material del curso.'}</Aviso>
        {curso.accesoContenido !== false && curso.estadoInscripcion !== 'CANCELADA' && (aulaDemo || !modoDemoActivo) && <EnlaceEvaluaciones curso={curso} />}
      </>
    ) : <>
      {cobro === 'PREVIO' && <Aviso tipo="advertencia" titulo="Pago antes de llevar el curso">Al inscribirte tendrás hasta {plazo} para pagar{limite ? ', sin superar la fecha límite del curso' : ''}. Mientras tanto no podrás ver el contenido ni registrar asistencia.</Aviso>}
      {cobro === 'CERTIFICADO' && <Aviso titulo="Pagas solo el certificado">Llevas el curso gratis. Pagas la constancia al terminar, si cumples los requisitos.</Aviso>}
      {cobro === 'GRATUITO' && <Aviso tipo="exito" titulo="Curso gratuito">Ni la inscripción ni la constancia requieren pago.</Aviso>}
      {sinCupos && <div role="status" className="rounded-lg bg-warning-soft px-3.5 py-3 text-sm text-warning">
        <p className="font-semibold">Este curso no tiene cupos disponibles</p>
        <p>No puedes inscribirte.</p>
      </div>}
      <Boton onClick={alInscribirme} disabled={sinCupos} className="h-12 w-full text-base">{sinCupos ? 'Sin cupos' : 'Inscribirme'}</Boton>
      {cobro !== 'GRATUITO' && <p className="text-xs leading-4 text-muted">Formas de pago: tarjeta o Yape (en línea), transferencia BCP o efectivo en la sede.</p>}
    </>}
  </section>
}
