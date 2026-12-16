import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { esApiError, mensajeDeError } from '@/lib/api'
import { capacidades } from '@/lib/capacidades'
import { cn } from '@/lib/cn'
import { fechaCompleta } from '@/lib/formato'
import { CERTIFICADOS_CURSO } from '@/servicios/cursos'
import { normalizarCodigo, useCertificado, type CertificadoPublico, type EstadoCertificado } from '@/servicios/certificados'
import { ConsultaPorDni } from './ConsultaPorDni'

const PRESENTACION: Record<EstadoCertificado, { etiqueta: string; tono: 'exito' | 'peligro' | 'advertencia' }> = {
  VALIDO: { etiqueta: 'Válido', tono: 'exito' },
  ANULADO: { etiqueta: 'Anulado', tono: 'peligro' },
  REEMPLAZADO: { etiqueta: 'Reemplazado', tono: 'advertencia' },
}

/**
 * 5.2 · Verificar certificado (pública). El QR del certificado abre `/verificar/:codigo`,
 * así el resultado (5.3 / 5.3a / 5.3b) aparece sin escribir nada.
 */
export function VerificarCertificadoPagina() {
  const { codigo } = useParams()
  return <VerificacionCertificado key={codigo ?? ''} />
}

function VerificacionCertificado() {
  const { codigo: codigoRuta } = useParams()
  const codigo = codigoRuta ? normalizarCodigo(codigoRuta) : undefined
  const navegar = useNavigate()
  const [texto, cambiarTexto] = useState(codigo ?? '')
  const [errorCampo, cambiarErrorCampo] = useState('')
  const certificado = useCertificado(codigo)
  const [parametros] = useSearchParams()
  const porDni = capacidades.constanciasDni && !codigo && parametros.get('por') === 'dni'

  const verificar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const escrito = normalizarCodigo(texto)
    if (!escrito) return cambiarErrorCampo('Escribe el código que aparece en el certificado.')
    cambiarErrorCampo('')
    if (escrito === codigo) void certificado.refetch()
    else navegar(`/verificar/${encodeURIComponent(escrito)}`)
  }

  return (
    <PaginaPublica>
      <div className="mx-auto flex w-full max-w-140 flex-col gap-4 px-4 pt-6 pb-8 sm:pt-10">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink">{porDni ? 'Consultar constancias' : 'Verificar certificado'}</h1>
          <p className="mt-1 text-sm text-muted">{porDni ? 'Busca con el DNI y el primer apellido.' : 'Escanea el QR del certificado o escribe su código.'}</p>
        </div>

        {capacidades.constanciasDni && (
          <nav aria-label="Forma de consulta" className="flex gap-6">
            <Pestana to="/verificar" activa={!porDni}>Por código</Pestana>
            <Pestana to="/verificar?por=dni" activa={porDni}>Por DNI</Pestana>
          </nav>
        )}

        {porDni ? <ConsultaPorDni /> : <>
          <form onSubmit={verificar} noValidate className="flex flex-col gap-4 rounded-xl border border-line bg-white p-4 sm:p-5">
            <Campo etiqueta="Código del certificado" error={errorCampo}>
              <Entrada
                value={texto}
                onChange={(e) => cambiarTexto(e.target.value)}
                placeholder="Ej.: CPPP-7K4M-Q9X2"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                estado={errorCampo ? 'error' : 'normal'}
                className="uppercase placeholder:normal-case sm:h-12 sm:text-base"
              />
            </Campo>
            <Boton type="submit" cargando={certificado.isFetching} className="h-12 w-full text-base sm:h-10 sm:w-auto sm:self-end sm:text-sm">
              Verificar
            </Boton>
          </form>

          {certificado.isError ? (
            <Alerta tipo="error">
              {esApiError(certificado.error, 'CERTIFICADO_NO_EXISTE')
                ? 'No encontramos un certificado con ese código. Revisa que esté bien escrito.'
                : mensajeDeError(certificado.error, 'No pudimos verificar el certificado. Intenta de nuevo.')}
            </Alerta>
          ) : (
            certificado.data && !certificado.isFetching && <Resultado certificado={certificado.data} />
          )}
        </>}
      </div>
    </PaginaPublica>
  )
}

function Pestana({ to, activa, children }: { to: string; activa: boolean; children: ReactNode }) {
  return (
    <Link to={to} replace aria-current={activa ? 'page' : undefined}
      className={cn('flex min-h-11 items-center border-b-2 text-sm font-medium', activa ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink')}>
      {children}
    </Link>
  )
}

const CAJA_ESTADO = {
  exito: 'bg-success-soft text-success',
  peligro: 'bg-danger-soft text-danger',
  advertencia: 'bg-warning-soft text-warning',
}

function Resultado({ certificado }: { certificado: CertificadoPublico }) {
  const { etiqueta, tono } = PRESENTACION[certificado.estado]

  return (
    <section aria-live="polite" aria-label="Resultado de la verificación" className="flex flex-col gap-4 wrap-anywhere">
      <div role="status" className={cn('flex flex-col gap-0.5 rounded-lg px-4 py-3 text-sm', CAJA_ESTADO[tono])}>
        <p className="font-semibold">Estado: {etiqueta}</p>
        {certificado.estado === 'VALIDO' ? (
          <p>{certificado.demo ? 'Registro de demostración verificado.' : 'Este certificado es auténtico.'}</p>
        ) : certificado.estado === 'ANULADO' ? (
          <p>Este certificado fue anulado y no tiene validez.</p>
        ) : (
          <>
            <p>Este certificado fue reemplazado por el código {certificado.reemplazadoPor}.</p>
            {certificado.reemplazadoPor && (
              <Link to={`/verificar/${encodeURIComponent(certificado.reemplazadoPor)}`} className="font-semibold underline">
                Ver certificado vigente
              </Link>
            )}
          </>
        )}
      </div>

      {certificado.demo && <Alerta tipo="advertencia">Documento de demostración. Sin validez oficial.</Alerta>}

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-white px-4 py-5 sm:px-5">
        <h2 className="font-serif text-xl font-bold text-ink">Datos del certificado</h2>
        <dl className="flex flex-col gap-2.5 text-sm">
          <Dato termino="Nombre">{certificado.nombre}</Dato>
          <Dato termino={certificado.tipo === 'PROGRAMA' ? 'Programa' : 'Curso'}>{certificado.curso}</Dato>
          <Dato termino="Horas">{`${certificado.horasLectivas} horas lectivas`}</Dato>
          <Dato termino="Fecha de emisión">{fechaCompleta(certificado.emitidoEn)}</Dato>
          <Dato termino="Tipo">{certificado.tipo === 'PROGRAMA' ? 'Programa de especialización' : CERTIFICADOS_CURSO[certificado.tipo]}</Dato>
        </dl>
        {certificado.estado === 'VALIDO' && (
          <Link to={`/certificados/${encodeURIComponent(certificado.codigo)}`} className="text-sm font-semibold text-brand underline">
            Ver el certificado
          </Link>
        )}
      </div>
    </section>
  )
}

function Dato({ termino, children }: { termino: string; children: ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt className="shrink-0 text-muted">{termino}:</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  )
}
