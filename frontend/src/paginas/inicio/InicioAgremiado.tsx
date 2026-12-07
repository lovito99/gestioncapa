import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Alerta } from '@/components/ui/Alerta'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta, fechaHoraSesion } from '@/lib/formato'
import { ETIQUETA_MODALIDAD, ETIQUETA_MODALIDAD_SESION } from '@/paginas/cursos/formatoCurso'
import { soles } from '@/paginas/cursos/reglasCurso'
import { descargarCertificado } from '@/servicios/certificados'
import { CERTIFICADOS_CURSO } from '@/servicios/cursos'
import { guardarDescarga } from '@/servicios/historial'
import type { CursoInicio, PanelInicio } from '@/types/inicio'
import { Bloque, botonPrimario, botonSecundario, Encabezado, FilaBloque, tarjetaInicio, tituloTarjeta } from './piezas'

type Datos = Extract<PanelInicio, { rol: 'AGREMIADO' }>

const venceTexto = (iso: string) => new Intl.DateTimeFormat('es-PE',
  { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Lima' }).format(new Date(iso))

function detalleCurso({ modalidad, avance }: CursoInicio) {
  const partes: string[] = modalidad ? [ETIQUETA_MODALIDAD[modalidad]] : []
  if (avance) {
    partes.push(avance.tipo === 'ACTIVIDADES'
      ? `${avance.completadas} de ${avance.total} actividades · ${avance.total ? Math.round(avance.completadas * 100 / avance.total) : 0} %`
      : `${avance.completadas} de ${avance.total} sesiones asistidas`)
  }
  return partes.join(' · ') || 'Inscripción confirmada'
}

export function InicioAgremiado({ datos, nombre }: { datos: Datos; nombre: string }) {
  const descarga = useMutation({ mutationFn: descargarCertificado, onSuccess: (archivo, codigo) => guardarDescarga(archivo, `constancia-${codigo}.pdf`) })
  const sinActividad = !datos.cursos.total && !datos.sesiones.total && !datos.pagos.total && !datos.certificados.total

  return <>
    <Encabezado titulo={`Hola, ${nombre}`} texto="Esto es lo más importante para ti hoy." />
    {sinActividad ? (
      <section aria-label="Cursos en curso" className={`${tarjetaInicio} items-start`}>
        <h2 className={tituloTarjeta}>Aún no tienes cursos</h2>
        <p className="text-sm text-muted">Cuando te inscribas verás aquí tus sesiones, pagos y certificados.</p>
        <Link to="/catalogo" className={botonPrimario}>Ver catálogo</Link>
      </section>
    ) : <>
      <Bloque titulo="Cursos en curso" vacio="No tienes cursos en curso." hay={datos.cursos.total > 0} enlace={{ to: '/participante/cursos', texto: 'Ver mis cursos' }}>
        {datos.cursos.items.map((curso) => {
          const grabado = curso.modalidad === 'GRABADO'
          const texto = grabado ? 'Continuar' : 'Ver detalle'
          return <FilaBloque key={curso.id} titulo={curso.titulo} detalle={detalleCurso(curso)}
            accion={<Link to={grabado ? `/cursos/${curso.id}/aula` : `/cursos/${curso.id}`} aria-label={`${texto}: ${curso.titulo}`}
              className={grabado ? botonPrimario : botonSecundario}>{texto}</Link>} />
        })}
      </Bloque>
      <Bloque titulo="Próximas sesiones" vacio="No hay próximas sesiones." hay={datos.sesiones.total > 0} enlace={{ to: '/participante/clases', texto: 'Ver todas las sesiones' }}>
        {datos.sesiones.items.map((sesion) => {
          const virtual = sesion.modalidad === 'VIRTUAL'
          return <FilaBloque key={sesion.id}
            titulo={<Link to={`/participante/clases/${sesion.id}`} className="hover:underline">{sesion.cursoTitulo ? `${sesion.cursoTitulo} · ${sesion.nombre}` : sesion.nombre}</Link>}
            detalle={`${fechaHoraSesion(sesion.fecha, sesion.horaInicio)}${sesion.lugar ? ` · ${sesion.lugar}` : ''}`}
            etiqueta={sesion.modalidad && <Etiqueta tono="marca">{ETIQUETA_MODALIDAD_SESION[sesion.modalidad]}</Etiqueta>}
            accion={<Link to={virtual ? `/participante/clases/${sesion.id}` : '/participante/mi-qr'} aria-label={`${virtual ? 'Ver clase' : 'Mi QR'}: ${sesion.nombre}`}
              className={botonSecundario}>{virtual ? 'Ver clase' : 'Mi QR'}</Link>} />
        })}
      </Bloque>
      <Bloque titulo="Pagos pendientes" vacio="No tienes pagos pendientes." hay={datos.pagos.total > 0} enlace={{ to: '/participante/cursos', texto: 'Ver pagos en mis cursos' }}>
        {datos.pagos.items.map((pago) => <FilaBloque key={pago.id}
          titulo={`${pago.cursoTitulo} · ${soles(pago.importeCentimos / 100)}`}
          detalle={pago.venceEn ? `Paga hasta el ${venceTexto(pago.venceEn)}` : pago.concepto === 'CONSTANCIA' ? 'Pago de la constancia' : 'Pago del curso'}
          etiqueta={<Etiqueta tono="advertencia">Pendiente de pago</Etiqueta>}
          accion={<Link to={`/cursos/${pago.cursoId}/pagar`} aria-label={`Pagar ${pago.cursoTitulo}`} className={botonPrimario}>Pagar</Link>} />)}
      </Bloque>
      <Bloque titulo="Certificados nuevos" vacio="No tienes certificados nuevos en los últimos 30 días." hay={datos.certificados.total > 0} enlace={{ to: '/participante/certificados', texto: 'Ver mis certificados' }}>
        {datos.certificados.items.map((certificado) => <FilaBloque key={certificado.codigo}
          titulo={<Link to={`/certificados/${encodeURIComponent(certificado.codigo)}`} className="hover:underline">{certificado.cursoTitulo}</Link>}
          detalle={certificado.tipo ? `${CERTIFICADOS_CURSO[certificado.tipo]} · ${certificado.codigo}` : `Emitido el ${fechaCompleta(certificado.emitidoEn)}`}
          etiqueta={<Etiqueta tono="exito">Nuevo</Etiqueta>}
          accion={<button type="button" disabled={descarga.isPending} onClick={() => descarga.mutate(certificado.codigo)}
            aria-label={`Descargar ${certificado.cursoTitulo}`} className={botonSecundario}>Descargar</button>} />)}
      </Bloque>
      {descarga.isError && <Alerta tipo="error">{mensajeDeError(descarga.error, 'No pudimos descargar el certificado.')}</Alerta>}
    </>}
  </>
}
