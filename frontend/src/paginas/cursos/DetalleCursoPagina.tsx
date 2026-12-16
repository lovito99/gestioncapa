import { Award, Calendar, Clock, UserRound, Users } from 'lucide-react'
<<<<<<< HEAD
import { EnlacesLegales } from '@/components/legal/EnlacesLegales'
import { useState, type FormEvent } from 'react'
=======
import { useCallback, useId, useState, type FormEvent } from 'react'
>>>>>>> main
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { capacidades } from '@/lib/capacidades'
import { cn } from '@/lib/cn'
import { tituloModulo } from '@/lib/tituloModulo'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { EtiquetaEstadoCurso } from '@/components/ui/Etiqueta'
import { esApiError, mensajeDeError } from '@/lib/api'
import { cursoTieneAulaDemo, modoDemoActivo } from '@/lib/aulaGrabadaDemo'
import { cursos, descargarMaterialPdf, leerPdfBase64 as leerPdf, type DetalleCurso, type MaterialEntrada, type ModuloCurso } from '@/servicios/cursos'
import { BotonCompartir } from './CompartirCurso'
import { VerificacionesCurso } from './VerificacionesCurso'
import { ConfirmarInscripcion } from './ConfirmarInscripcion'
import { cuposCurso, fechasCurso } from './formatoCurso'
import { PagoCurso } from './PagoCurso'
import { PagoCerrado } from './PagoCerrado'
import { perdioElCupo, textoLimite } from '@/lib/plazoPago'
import { EtiquetaCategoria, EtiquetaCobro, EtiquetaModalidad, FilaDato, PortadaCurso, PreciosCurso } from './piezasCurso'
import { modalidadCobroDe, precioPara, soles, textoPlazo } from './reglasCurso'
import { SesionesCurso } from './SesionesCurso'
import { SesionesDetalle } from './SesionesDetalle'
import { TrabajoFinal } from './TrabajoFinal'
import { CursoPrevio } from './CursoPrevio'
import { useAvanceRequisitos } from '@/servicios/requisitosCurso'
import { AvanceRequisitos } from './AvanceRequisitos'
import { MiConvocatoria } from './MiConvocatoria'

import { GestionLeccionesYoutube } from './lecciones/GestionLeccionesYoutube'

export function DetalleCursoPagina() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const cache = useQueryClient()
  const navegar = useNavigate()
  const [confirmando, cambiarConfirmando] = useState(false)
  const consulta = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id),
    refetchInterval:query=>query.state.data?.miInscripcion?.estadoEntrega==='RETENIDA' && query.state.data.miInscripcion.estadoFinanciero==='PAGADO'?3000:false })
  const inscripcion = useMutation({ mutationFn: () => cursos.inscribirme(id, consulta.data?.versionCobro, consulta.data?.miPrecio?.tipo), onSuccess: async (resultado) => {
    void cache.invalidateQueries({ queryKey: ['avisos'] })
    await Promise.all([cache.invalidateQueries({ queryKey: ['curso', id] }), cache.invalidateQueries({ queryKey: ['cursos'] }), cache.invalidateQueries({ queryKey: ['historial'] }), cache.invalidateQueries({ queryKey: ['participante', 'clases'] })])
    cambiarConfirmando(false)
    if (resultado.estado === 'PENDIENTE_VERIFICACION') toast.info('Inscripción pendiente de verificación.')
    else if (resultado.estado === 'PENDIENTE_PAGO') navegar(`/cursos/${id}/pagar`)
    else toast.success('Inscripción confirmada. Ya puedes ver el curso.')
  }, onError: async () => { await Promise.all([cache.invalidateQueries({ queryKey: ['requisitosCurso', id] }), cache.invalidateQueries({ queryKey: ['curso', id] }), cache.invalidateQueries({ queryKey: ['cursos'] })]) } })
  const publicar = useMutation({ mutationFn: () => cursos.publicar(id), onSuccess: async () => { await Promise.all([cache.invalidateQueries({ queryKey: ['curso', id] }), cache.invalidateQueries({ queryKey: ['cursos'] })]) } })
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
        {!grabado && <SesionesDetalle sesiones={sesiones}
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
<<<<<<< HEAD
        <EnlacesLegales />
=======
        {usuario?.rol === 'ADMIN' && curso.estado !== 'CERRADO' && <CursoPrevio key={`previo-${id}`} cursoId={id} />}
        <EnlaceTerminos className="text-sm font-semibold text-brand underline" />
>>>>>>> main
      </aside>
    </div>

    <ConfirmarInscripcion key={`${curso.id}:${curso.impedimentoInscripcion?.codigo}:${curso.versionCobro}:${curso.miPrecio?.tipo}:${curso.miPrecio?.importe}`}
      curso={curso} abierto={confirmando} onCerrar={() => cambiarConfirmando(false)} onConfirmar={() => inscripcion.mutate()}
      confirmando={inscripcion.isPending} error={inscripcion.isError ? mensajeDeError(inscripcion.error, 'No pudimos registrar tu inscripción.') : undefined} />

    {curso.miInscripcion && agremiado && curso.miInscripcion.estadoEntrega === 'RETENIDA' && <Aviso tipo="advertencia" titulo={curso.miInscripcion.estadoFinanciero === 'PAGADO' ? 'Pago confirmado' : 'Constancia retenida'}>
      {curso.miInscripcion.estadoFinanciero === 'PAGADO' ? 'Estamos preparando tu constancia.' : 'Cumples los requisitos académicos y falta confirmar el pago de la constancia.'}
    </Aviso>}
    {agremiado && curso.miInscripcion?.pagoId && curso.estadoInscripcion !== 'PENDIENTE_PAGO' && <PagoCurso pagoId={curso.miInscripcion.pagoId} />}
    {/* La asistencia, los requisitos y el material son para quien gestiona el curso o ya está inscrito */}
    {!grabado && (gestion || curso.inscrito) && <SesionesCurso curso={curso} administrador={usuario?.rol === 'ADMIN' && curso.estado !== 'CERRADO'} participante={agremiado} sinLista />}
    {puedeAgregar && grabado && !modoDemoActivo && <GestionLeccionesYoutube key={id} cursoId={id} modulos={curso.modulos} />}
    {(gestion || (curso.inscrito && curso.accesoContenido !== false && !aulaDemo)) && <>
      <h2 className="font-serif text-xl leading-7 font-bold text-ink">{puedeAgregar ? 'Material del curso' : 'Módulos y material'}</h2>
      <ol className="space-y-4">{curso.modulos.map(modulo => <Modulo key={modulo.id} cursoId={id} modulo={modulo} puedeAgregar={puedeAgregar} />)}</ol>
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
    {limite && !limite.cerrado && (!curso.inscrito || pendiente) && <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm leading-5 text-warning">Paga antes del {textoLimite(limite.limite)}</p>}
    {cerrado ? (
      <Aviso tipo="advertencia" titulo="Pago cerrado">El plazo para pagar este curso venció el {textoLimite(limite!.limite)} Si el CPPP lo reabre, podrás inscribirte.</Aviso>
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
      {cobro === 'PREVIO' && <Aviso tipo="advertencia" titulo="Pago antes de llevar el curso">Al inscribirte tendrás {plazo} para pagar. Mientras tanto no podrás ver el contenido ni registrar asistencia.</Aviso>}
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

const TIPOS_MATERIAL = [['PDF', 'PDF'], ['ENLACE', 'Enlace'], ['VIDEO', 'Video']] as const

function Modulo({ cursoId, modulo, puedeAgregar }: { cursoId: string; modulo: ModuloCurso; puedeAgregar: boolean }) {
  const cache = useQueryClient()
  const [tipo, cambiarTipo] = useState<'PDF' | 'ENLACE' | 'VIDEO'>('PDF')
  const [error, cambiarError] = useState('')
  const [ocupado, cambiarOcupado] = useState(false)
  const [descargando, cambiarDescargando] = useState(false)
  const [agregando, cambiarAgregando] = useState(false)
  const [aQuitar, cambiarAQuitar] = useState<ModuloCurso['materiales'][number] | null>(null)
  const quitar = useMutation({
    mutationFn: (materialId: string) => cursos.quitarMaterial(cursoId, modulo.id, materialId),
    onSuccess: async () => {
      cambiarAQuitar(null)
      await cache.invalidateQueries({ queryKey: ['curso', cursoId] })
    },
  })
  const formularioAlta = useId()
  const cerrarAlta = useCallback(() => { cambiarAgregando(false); cambiarError('') }, [])
  const guardar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const formulario = evento.currentTarget
    const datos = new FormData(formulario)
    cambiarError(''); cambiarOcupado(true)
    try {
      const titulo = String(datos.get('titulo') ?? '').trim()
      let entrada: MaterialEntrada
      if (tipo === 'PDF') {
        const archivo = datos.get('archivo')
        if (!(archivo instanceof File) || !archivo.size) throw new Error('Selecciona un archivo PDF.')
        entrada = { titulo, tipo, contenidoBase64: await leerPdf(archivo) }
      } else entrada = { titulo, tipo, url: String(datos.get('url') ?? '').trim() }
      await cursos.material(cursoId, modulo.id, entrada)
      formulario.reset()
      cambiarAgregando(false)
      await cache.invalidateQueries({ queryKey: ['curso', cursoId] })
    } catch (fallo) { cambiarError(fallo instanceof Error ? fallo.message : 'No pudimos agregar el material.') }
    finally { cambiarOcupado(false) }
  }
  const descargar = async (materialId: string) => {
    cambiarError(''); cambiarDescargando(true)
    try {
      await descargarMaterialPdf(cursoId, modulo.id, materialId)
    } catch { cambiarError('No pudimos descargar el PDF. Revisa tu conexión e intenta de nuevo.') }
    finally { cambiarDescargando(false) }
  }
  return <li className="min-w-0 space-y-3 rounded-xl border border-line bg-white p-4 sm:p-6">
    <h3 className="font-serif text-lg font-bold text-ink">{tituloModulo(modulo)}</h3>
    {modulo.materiales.length === 0 ? <p className="text-sm text-muted">Aún no hay material en este módulo.</p> : <ul className="space-y-2">{modulo.materiales.map(material => <li key={material.id}
      className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
      <div className="min-w-0">
        {material.tipo === 'PDF' ? <button type="button" disabled={descargando} className="text-left text-brand underline" onClick={() => void descargar(material.id)}>Descargar PDF: {material.titulo}</button> :
          material.url ? <a className="text-brand underline" href={material.url} target="_blank" rel="noopener noreferrer">{material.tipo === 'VIDEO' ? 'Video' : 'Enlace'}: {material.titulo} <span className="sr-only">(abre otra pestaña)</span></a> :
            <Link className="text-brand underline" to={`/cursos/${cursoId}/aula`}>Ver en el aula: {material.titulo}</Link>}
      </div>
      {puedeAgregar && capacidades.quitarMaterial && <button type="button" aria-label={`Quitar ${material.titulo}`}
        className="min-h-10 shrink-0 rounded px-2 text-sm font-semibold text-brand hover:underline" onClick={() => { quitar.reset(); cambiarAQuitar(material) }}>Quitar</button>}
    </li>)}</ul>}
    {puedeAgregar && <Boton variante="secundario" className="text-brand ring-brand" aria-label={`Agregar material a ${modulo.titulo}`}
      onClick={() => { cambiarError(''); cambiarTipo('PDF'); cambiarAgregando(true) }}>+ Agregar material</Boton>}
    {error && !agregando && <p role="alert" className="text-danger">{error}</p>}
    <Dialogo abierto={puedeAgregar && agregando} onCerrar={cerrarAlta} titulo="Agregar material"
      acciones={<>
        <Boton variante="secundario" className="bg-transparent text-brand ring-0 hover:bg-brand-soft" disabled={ocupado} onClick={cerrarAlta}>Cancelar</Boton>
        <Boton type="submit" form={formularioAlta} cargando={ocupado}>Agregar</Boton>
      </>}>
      <form id={formularioAlta} onSubmit={e => void guardar(e)}>
        <fieldset disabled={ocupado} className="grid min-w-0 gap-3">
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-ink">Tipo</legend>
            <div className="grid grid-cols-3 gap-2">{TIPOS_MATERIAL.map(([valor, texto]) => <label key={valor}
              className={cn('flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm text-ink', tipo === valor ? 'border-brand bg-brand-soft' : 'border-line')}>
              <input type="radio" name="tipo" value={valor} checked={tipo === valor} onChange={() => cambiarTipo(valor)} className="accent-brand" />{texto}
            </label>)}</div>
          </fieldset>
          <Campo etiqueta="Título" obligatorio><Entrada name="titulo" required maxLength={160} data-autofocus /></Campo>
          {tipo === 'PDF' ? <Campo etiqueta="Archivo" obligatorio ayuda="PDF de hasta 5 MB."><Entrada className="h-auto min-h-11 py-2 sm:h-auto" name="archivo" type="file" accept="application/pdf,.pdf" required /></Campo>
            : <Campo etiqueta="URL HTTPS" obligatorio><Entrada name="url" type="url" pattern="https://.*" maxLength={2048} required placeholder="https://…" /></Campo>}
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </form>
    </Dialogo>
    <Dialogo abierto={!!aQuitar} onCerrar={() => cambiarAQuitar(null)} titulo="¿Quitar este material?"
      acciones={<>
        <Boton variante="secundario" data-autofocus onClick={() => cambiarAQuitar(null)}>Cancelar</Boton>
        <Boton variante="peligro" cargando={quitar.isPending} onClick={() => aQuitar && quitar.mutate(aQuitar.id)}>Quitar material</Boton>
      </>}>
      <p>«{aQuitar?.titulo}» dejará de estar disponible para los participantes del curso.</p>
      {quitar.isError && <p role="alert" className="mt-2 text-danger">{mensajeDeError(quitar.error, 'No pudimos quitar el material.')}</p>}
    </Dialogo>
  </li>
}
