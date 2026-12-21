import { useState } from 'react'
import { PdfEmitido } from './PdfEmitido'
import { guardarDescarga } from '@/servicios/historial'
import { Download, Printer } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useParams } from 'react-router-dom'
import insignia from '@/assets/insignia-cppp.png'
import { useAuth } from '@/auth/useAuth'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Cargando } from '@/components/ui/Estados'
import { esApiError, mensajeDeError } from '@/lib/api'
import { CPPP } from '@/lib/cppp'
import { notaVigesimal, rangoFechas } from '@/lib/formato'
import { descargarCertificado, normalizarCodigo, useDocumentoCertificado, type CertificadoDocumento, type Documento, type DocumentoPrograma } from '@/servicios/certificados'
import { MODALIDADES_CURSO } from '@/servicios/cursos'

/** 5.1 · Constancia o certificado listo para imprimir o guardar como PDF desde el navegador. */
export function CertificadoPagina() {
  const { codigo = '' } = useParams()
  const { usuario } = useAuth()
  const certificado = useDocumentoCertificado(normalizarCodigo(codigo), usuario?.id)
  const [descargando, cambiarDescargando] = useState(false)
  const [errorDescarga, cambiarErrorDescarga] = useState('')
  const descargar = async (documento: Documento) => {
    cambiarDescargando(true); cambiarErrorDescarga('')
    const nombre = documento.tipo === 'PARTICIPACION' ? 'constancia' : 'certificado'
    try { guardarDescarga(await descargarCertificado(documento.codigo), `${nombre}-${documento.codigo}.pdf`) }
    catch (error) { cambiarErrorDescarga(mensajeDeError(error, 'No pudimos descargar el PDF.')) }
    finally { cambiarDescargando(false) }
  }

  return (
    <PaginaPublica className="print:bg-white">
      <div className="mx-auto flex w-full max-w-268 flex-col gap-4 px-4 pt-6 pb-10 print:max-w-none print:p-0">
        {certificado.isPending ? (
          <Cargando texto="Cargando el certificado…" />
        ) : certificado.isError ? (
          <Alerta tipo="error">
            {esApiError(certificado.error, 'CERTIFICADO_NO_EXISTE')
              ? 'No encontramos un certificado con ese código.'
              : mensajeDeError(certificado.error, 'No pudimos cargar el certificado.')}
          </Alerta>
        ) : certificado.data.estado !== 'VALIDO' ? (
          // Un certificado anulado o reemplazado no se vuelve a mostrar como documento
          <Alerta tipo="advertencia" titulo="Este certificado ya no está vigente">
            <Link to={`/verificar/${encodeURIComponent(certificado.data.codigo)}`} className="font-semibold underline">
              Ver el detalle en la verificación
            </Link>
          </Alerta>
        ) : certificado.data.tipo !== 'PROGRAMA' && certificado.data.plantillaCppp ? (
          <PdfEmitido key={certificado.data.codigo} certificado={certificado.data} />
        ) : (
          <>
            {certificado.data.demo && <Alerta tipo="advertencia">Documento de demostración. Sin validez oficial; firmas genéricas.</Alerta>}
            {errorDescarga && <Alerta tipo="error">{errorDescarga}</Alerta>}
            <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
              <p className="text-sm text-muted">Usa «Imprimir» y elige «Guardar como PDF» para descargarlo.</p>
              <Boton cargando={descargando} onClick={() => void descargar(certificado.data)}><Download className="size-4" aria-hidden />Descargar PDF</Boton>
              <Boton onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden />
                Imprimir
              </Boton>
            </div>
            {certificado.data.tipo === 'PROGRAMA' ? <Programa certificado={certificado.data} /> : (
              /* El documento mide como una hoja A4 horizontal; en celular se desplaza de lado */
              <div className="overflow-x-auto print:overflow-visible">
                <div className="flex flex-col gap-6 print:gap-0">
                  <Constancia certificado={certificado.data} />
                  {!!certificado.data.temario?.length && <Reverso certificado={certificado.data} />}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </PaginaPublica>
  )
}

const mesYAnio = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'America/Lima' })

/** Anverso del Figma 5.1: encabezado GEREDU/CPPP, tres firmas, QR y marca de demostración. */
function Constancia({ certificado }: { certificado: CertificadoDocumento }) {
  const aprobacion = certificado.tipo === 'APROBACION'
  const urlVerificacion = `${window.location.origin}/verificar/${encodeURIComponent(certificado.codigo)}`
  const modalidad = certificado.modalidad === 'GRABADO' ? 'grabada' : MODALIDADES_CURSO[certificado.modalidad].toLowerCase()
  const fechas = certificado.fechaInicio && certificado.fechaFin ? `${rangoFechas(certificado.fechaInicio, certificado.fechaFin)}, ` : ''

  return (
    <article className="relative flex aspect-[297/210] w-256 bg-page print:w-full print:break-inside-avoid">
      {/* Franja andina de la izquierda: rombos crema sobre rojo */}
      <div aria-hidden className="w-12 shrink-0 bg-[#a3171f] bg-[length:24px_24px] bg-center [background-image:linear-gradient(45deg,transparent_38%,var(--color-page)_38%,var(--color-page)_62%,transparent_62%),linear-gradient(-45deg,transparent_38%,var(--color-page)_38%,var(--color-page)_62%,transparent_62%)]" />
      <div className="flex flex-1 flex-col items-center gap-2.5 px-14 pt-8 pb-5 text-center">
        <div className="flex w-full items-center justify-center gap-6">
          {certificado.demo && <div aria-hidden className="flex size-20 shrink-0 flex-col items-center justify-center rounded-full border-4 border-[#a3171f] text-[11px] leading-3 font-bold text-[#a3171f]">
            <span>LOGO</span><span>GEREDU</span>
          </div>}
          <div className="min-w-0 flex-1">
            <p className="text-2xl font-bold text-ink uppercase">Gerencia Regional de Educación Cusco</p>
            <p className="text-[13px] font-medium text-ink uppercase">{CPPP.nombre} - {CPPP.region}</p>
          </div>
          <img src={insignia} alt="" width={70} height={96} className="h-20 w-auto shrink-0 object-contain" />
        </div>
        <h1 className={`mt-3 font-serif font-bold text-gold uppercase ${aprobacion ? 'text-4xl' : 'text-5xl'}`}>{aprobacion ? 'Certificado de aprobación a:' : 'Constancia a:'}</h1>
        <p className="w-full border-b-2 border-[#a3171f] pb-2 font-serif text-3xl font-bold text-ink">{certificado.nombre}</p>
        {certificado.dniEnmascarado && <p className="text-sm font-medium text-muted">DNI {certificado.dniEnmascarado}</p>}
        <p className="max-w-200 font-serif text-[15px] leading-6 text-ink italic">
          Por haber {aprobacion ? 'aprobado' : 'concluido satisfactoriamente, en calidad de PARTICIPANTE,'} el curso «{certificado.curso}», organizado por el {CPPP.nombre} - {CPPP.region} y
          desarrollado {fechas || 'en fechas no registradas, '}en modalidad {modalidad}, con una duración de {certificado.horasLectivas} horas lectivas.
        </p>
        {aprobacion && certificado.nota != null && <p className="text-base font-semibold text-ink">Nota: {notaVigesimal(certificado.nota)}</p>}
        <p className="w-full max-w-200 text-right font-serif text-sm text-ink">Cusco, {mesYAnio.format(new Date(certificado.emitidoEn))}</p>

        <div className="mt-auto flex w-full items-end justify-between gap-6">
          <Firma nombre="Firma autorizada" cargo="Gerente Regional de Educación" />
          <Firma nombre="Firma autorizada" cargo="Dirección de Gestión Pedagógica" />
          <Firma nombre={CPPP.decano.nombre} cargo={`${CPPP.decano.cargo} - CPPP-RC`} />
          <div className="flex flex-col items-center gap-1.5">
            <a href={urlVerificacion} aria-label={`Verificar el certificado ${certificado.codigo}`}>
              <QRCodeSVG value={urlVerificacion} size={88} marginSize={0} title="Código QR para verificar el certificado" />
            </a>
            <p className="text-xs font-semibold text-ink">Código: {certificado.codigo}</p>
          </div>
        </div>
        {certificado.demo && <p className="text-base font-bold text-brand uppercase">Demo / sin validez oficial</p>}
      </div>
    </article>
  )
}

/** Reverso del Figma 5.1: temario, expositores y horas, con el recuadro de registro de la GEREDU. */
function Reverso({ certificado }: { certificado: CertificadoDocumento }) {
  const urlVerificacion = `${window.location.origin}/verificar/${encodeURIComponent(certificado.codigo)}`
  const temario = certificado.temario ?? []
  const celda = 'border border-ink/60 px-2 py-1.5'
  return (
    <article aria-label="Reverso del certificado" className="relative flex aspect-[297/210] w-256 flex-col gap-3 bg-page px-14 py-8 print:w-full print:break-before-page print:break-inside-avoid">
      <div className="flex items-center justify-center gap-6 text-center">
        {certificado.demo && <div aria-hidden className="flex size-16 shrink-0 flex-col items-center justify-center rounded-full border-4 border-[#a3171f] text-[10px] leading-3 font-bold text-[#a3171f]"><span>LOGO</span><span>GEREDU</span></div>}
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-bold text-ink uppercase">Gerencia Regional de Educación Cusco</p>
          <p className="text-[13px] font-medium text-ink uppercase">{CPPP.nombre} - {CPPP.region}</p>
        </div>
        <img src={insignia} alt="" width={70} height={96} className="h-16 w-auto shrink-0 object-contain" />
      </div>
      <table className="w-full border-collapse text-left text-xs text-ink">
        <caption className="border border-ink/60 bg-[#f3d9bf] px-2 py-1.5 text-center font-bold uppercase">Curso seminario taller: {certificado.curso}</caption>
        <thead className="bg-[#f3d9bf] font-bold uppercase">
          <tr><th className={`${celda} w-10 text-center`}>N°</th><th className={celda}>Temario</th><th className={`${celda} text-center`}>Expositores y facilitadores</th><th className={`${celda} w-20 text-center`}>Horas</th></tr>
        </thead>
        <tbody>
          {temario.map((tema, indice) => <tr key={tema.titulo}>
            <td className={`${celda} text-center`}>{indice + 1}</td><td className={celda}>{tema.titulo}</td>
            <td className={`${celda} text-center`}>{tema.expositor}</td><td className={`${celda} text-center font-semibold`}>{tema.horas}</td>
          </tr>)}
          <tr className="font-bold uppercase">
            <td className={celda} /><td className={`${celda} text-center`} colSpan={2}>Total</td>
            <td className={`${celda} text-center normal-case`}>{certificado.horasLectivas} horas lectivas</td>
          </tr>
        </tbody>
      </table>
      <div className="mt-auto flex items-end justify-between gap-6">
        <div className="w-64 border border-dashed border-ink/60 p-3 text-center text-[11px] leading-4 font-bold uppercase">
          <p>Gerencia Regional de Educación</p><p>Registro de inscripción</p><p>Certificado de capacitación</p><p>N.°: ............ Fecha: ............</p>
        </div>
        <p className="text-lg text-ink">Certificado N.° {certificado.codigo}</p>
        <QRCodeSVG value={urlVerificacion} size={80} marginSize={0} title="Código QR para verificar el certificado" />
      </div>
      {certificado.demo && <p className="text-center text-base font-bold text-[#a3171f] uppercase">Demo / sin validez oficial</p>}
    </article>
  )
}

function Firma({ nombre, cargo }: { nombre: string; cargo: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-0.5 pt-10">
      <span aria-hidden className="h-0.5 w-full bg-[#a3171f]" />
      <p className="text-xs font-bold text-ink uppercase">{nombre}</p>
      <p className="text-[11px] text-muted uppercase">{cargo}</p>
    </div>
  )
}

function Programa({ certificado }: { certificado: DocumentoPrograma }) {
  const enlace = window.location.origin + '/verificar/' + encodeURIComponent(certificado.codigo)
  return <article className="mx-auto w-full max-w-200 space-y-6 rounded-xl border-2 border-brand bg-page p-5 text-center wrap-anywhere sm:p-10">
    <header className="space-y-2">
      <img src={insignia} alt="" className="mx-auto h-20" />
      <p className="text-sm font-medium">{CPPP.nombre} · {CPPP.region}</p>
      <h1 className="font-serif text-2xl font-bold text-brand sm:text-3xl">Programa de especialización</h1>
      <h2 className="text-xl font-semibold">{certificado.curso}</h2>
    </header>
    <p>Se certifica que <strong>{certificado.nombre}</strong> aprobó todos los cursos del programa.</p>
    <ul className="divide-y divide-line border-y border-line text-left">
      {certificado.cursos.map((curso, indice) => <li key={indice} className="flex justify-between gap-4 py-2">
        <span>{curso.titulo}</span><span className="shrink-0">{curso.horasLectivas} h</span>
      </li>)}
    </ul>
    <div className="flex flex-wrap justify-center gap-x-6 gap-y-1 font-semibold">
      <span>{certificado.horasLectivas} horas lectivas</span>
      <span>Nota promedio: {notaVigesimal(certificado.nota)}</span>
    </div>
    <footer className="space-y-2 text-sm print:break-inside-avoid">
      <p>Emitido en Cusco, {mesYAnio.format(new Date(certificado.emitidoEn))}</p>
      <a href={enlace} className="inline-block" aria-label={`Verificar el certificado ${certificado.codigo}`}>
        <QRCodeSVG value={enlace} marginSize={4} size={128} title="Código QR para verificar el certificado" />
      </a>
      <p>{certificado.codigo}</p>
      {certificado.demo && <p className="font-bold text-brand">Demo / sin validez oficial</p>}
    </footer>
  </article>
}
