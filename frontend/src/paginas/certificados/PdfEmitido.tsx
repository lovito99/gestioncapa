import { useEffect, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Cargando } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { notaVigesimal } from '@/lib/formato'
import { descargarCertificado, type CertificadoDocumento } from '@/servicios/certificados'
import { MODALIDADES_CURSO } from '@/servicios/cursos'
import { guardarDescarga } from '@/servicios/historial'

/** La vista, la impresión y la descarga usan los mismos bytes de la emisión. */
export function PdfEmitido({ certificado }: { certificado: CertificadoDocumento }) {
  const { codigo, curso, modalidad, nota, tipo, demo } = certificado
  const [pdf, cambiarPdf] = useState<{ archivo: Blob; url: string }>()
  const [error, cambiarError] = useState('')
  useEffect(() => {
    let activo = true
    let url: string | undefined
    descargarCertificado(codigo).then(archivo => {
      if (!activo) return
      url = URL.createObjectURL(archivo)
      cambiarPdf({ archivo, url })
    }).catch(causa => {
      if (activo) cambiarError(mensajeDeError(causa, 'No pudimos cargar el PDF.'))
    })
    return () => {
      activo = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [codigo])

  const nombre = tipo === 'PARTICIPACION' ? 'constancia' : 'certificado'
  return <>
    {demo && <Alerta tipo="advertencia">DEMO / SIN VALIDEZ OFICIAL</Alerta>}
    <h1 className="font-serif text-2xl font-bold text-ink wrap-anywhere">{curso}</h1>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <span>Modalidad {modalidad === 'GRABADO' ? 'grabada' : MODALIDADES_CURSO[modalidad].toLowerCase()}</span>
      {nota != null && <span>Nota: {notaVigesimal(nota)}</span>}
      <Link to={`/verificar/${encodeURIComponent(codigo)}`} className="font-semibold text-brand underline wrap-anywhere">
        Verificar el certificado {codigo}
      </Link>
    </div>
    {error ? <Alerta tipo="error">{error}</Alerta> : !pdf ? <Cargando texto="Cargando el PDF…" /> : <>
      <div className="flex flex-wrap items-center gap-4 print:hidden">
        <Boton onClick={() => guardarDescarga(pdf.archivo, `${nombre}-${codigo}.pdf`)}>
          <Download className="size-4" aria-hidden />Descargar PDF
        </Boton>
        <a href={pdf.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-brand underline">
          <Printer className="size-4" aria-hidden />Abrir para imprimir
        </a>
        <span className="text-sm text-muted">En el visor del PDF, elige papel A4 horizontal.</span>
      </div>
      <iframe title="PDF del certificado" src={pdf.url} className="aspect-[297/210] min-h-96 w-full" />
    </>}
  </>
}
