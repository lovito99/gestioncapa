import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff } from 'lucide-react'
import { useState, type InputHTMLAttributes, type Ref } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, Navigate,useLocation } from 'react-router-dom'
import { camposAcademicos, sinNumeroSobrante } from '@/lib/academico'
import { capacidades } from '@/lib/capacidades'
import { esquemaFormularioRegistro, esquemaRegistro as esquema, type FormularioRegistro as Formulario } from '@/lib/registro'
import { useAuth } from '@/auth/useAuth'
import { PaginaPublica } from '@/components/layout/Pagina'
import { EnlaceTerminos } from '@/components/layout/EnlaceTerminos'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { CamposAcademicos } from '@/components/CamposAcademicos'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada } from '@/components/ui/Entrada'
import { esApiError } from '@/lib/api'
import { CPPP } from '@/lib/cppp'
import { accesoConCurso,cursoDeBusqueda,destinoTrasAcceso } from '@/lib/retornoCurso'
import { useRegistro } from '@/servicios/auth'
import { useDocumentoConsentimiento } from '@/servicios/consentimiento'

/** Entrada con botón para mostrar u ocultar la contraseña; recibe id y aria-* desde Campo. */
function EntradaContrasena({
  estado,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { estado: 'normal' | 'error'; ref?: Ref<HTMLInputElement> }) {
  const [ver, setVer] = useState(false)
  return (
    <div className="relative">
      <Entrada {...props} estado={estado} type={ver ? 'text' : 'password'} className="pr-11" />
      <button
        type="button"
        onClick={() => setVer((v) => !v)}
        aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={ver}
        className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-light"
      >
        {ver ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  )
}

export function RegistroPagina() {
  const { usuario, iniciar } = useAuth()
  const ubicacion=useLocation()
  const curso=cursoDeBusqueda(ubicacion.search)
  const registro = useRegistro()
  if (usuario) return <Navigate to={destinoTrasAcceso(ubicacion.search, undefined, '/catalogo')} replace />

  return <FormularioCrearCuenta curso={curso} crear={async datos => iniciar(await registro.mutateAsync(datos))} />
}

export function FormularioCrearCuenta({ curso, correoGoogle, crear, cancelar }: {
  curso: string | null
  correoGoogle?: string
  crear: (datos: Formulario) => Promise<void>
  cancelar?: () => void
}) {
  const [errorRegistro, setErrorRegistro] = useState<unknown>(null)
  const [versionMarcada, cambiarVersionMarcada] = useState<string | null>()
  const documento = useDocumentoConsentimiento()
  const version = documento.data?.version ?? null
  const {
    control,
    register,
    handleSubmit,
    setError,
    resetField,
    formState: { errors, isSubmitted, isSubmitting },
  } = useForm<Formulario>({
    resolver: zodResolver(esquemaFormularioRegistro({ google: Boolean(correoGoogle), academico: capacidades.datosAcademicos })),
    defaultValues: {
      ...(correoGoogle && { email: correoGoogle, password: '' }),
      ...(capacidades.datosAcademicos && { tieneTitulo: false }),
    },
  })
  const acepta = useWatch({ control, name: 'aceptaPrivacidad' })
  const tieneTitulo = useWatch({ control, name: 'tieneTitulo' })

  const enviar = handleSubmit(async datos => {
    setErrorRegistro(null)
    if (!documento.isSuccess || documento.isFetching) return
    if (versionMarcada !== version) {
      resetField('aceptaPrivacidad')
      setError('aceptaPrivacidad', { message: 'Lee y acepta el documento vigente para continuar.' })
      return
    }
    try {
      await crear({ ...sinNumeroSobrante(datos), ...(version && { versionTerminos: version }) })
    } catch (error) {
      setErrorRegistro(error)
      if (!esApiError(error)) return
      if (esApiError(error, 'CONSENTIMIENTO_DESACTUALIZADO')) {
        resetField('aceptaPrivacidad')
        cambiarVersionMarcada(undefined)
        await documento.refetch()
      }
      for (const [campo, mensaje] of Object.entries(error.fields)) {
        if (campo in esquema.shape || campo in camposAcademicos) setError(campo as keyof Formulario, { message: mensaje })
      }
    }
  })

  const yaRegistrado = esApiError(errorRegistro, 'CUENTA_YA_REGISTRADA')
  const hayErroresDeCampo = isSubmitted && Object.keys(errors).length > 0
  const errorGeneral =
    !yaRegistrado && esApiError(errorRegistro) && errorRegistro.code !== 'VALIDACION' ? errorRegistro.message : null
  const estado = (campo: keyof Formulario) => (errors[campo] ? 'error' : 'normal')

  return (
    <PaginaPublica>
      <div className="mx-auto w-full max-w-140 px-4 py-8 sm:py-10">
        {cancelar
          ? <Boton variante="secundario" onClick={cancelar}>Volver a iniciar sesión</Boton>
          : <EnlaceVolver to={accesoConCurso('/login', curso)}>Volver a iniciar sesión</EnlaceVolver>}
        <h1 className="mt-4 text-2xl leading-8 font-bold text-ink">{correoGoogle ? 'Completa tu registro' : 'Crear cuenta'}</h1>
        <p className="mt-1 text-sm text-muted wrap-anywhere">{correoGoogle ? `Ingresaste con Google como ${correoGoogle}.` : 'Regístrate con tu DNI para inscribirte en los cursos del CPPP.'}</p>

        <form
          onSubmit={enviar}
          noValidate
          className="mt-5 flex flex-col gap-4 rounded-xl border border-line bg-white p-4 sm:p-5"
        >
          {yaRegistrado ? (
            <Alerta tipo="advertencia" titulo="Ya tienes una cuenta">
              El DNI o el correo que ingresaste ya está registrado.{' '}
              <Link to="/recuperar" className="block font-semibold underline underline-offset-2">
                Recuperar mi contraseña
              </Link>
            </Alerta>
          ) : hayErroresDeCampo ? (
            <Alerta tipo="error">Revisa los campos marcados para crear tu cuenta.</Alerta>
          ) : errorGeneral ? (
            <Alerta tipo="error">{errorGeneral}</Alerta>
          ) : null}

          <Campo etiqueta="DNI" obligatorio error={errors.dni?.message}>
            {/* HU-50: DNI y celular abren el teclado numérico en el celular */}
            <Entrada
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              placeholder="8 dígitos"
              estado={estado('dni')}
              {...register('dni')}
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombres" obligatorio error={errors.nombres?.message}>
              <Entrada autoComplete="given-name" placeholder="Tus nombres" estado={estado('nombres')} {...register('nombres')} />
            </Campo>
            <Campo etiqueta="Apellidos" obligatorio error={errors.apellidos?.message}>
              <Entrada autoComplete="family-name" placeholder="Tus apellidos" estado={estado('apellidos')} {...register('apellidos')} />
            </Campo>
          </div>

          <Campo etiqueta="Correo electrónico" obligatorio error={errors.email?.message}>
            <Entrada type="email" autoComplete="email" placeholder="nombre@correo.com" estado={estado('email')} readOnly={Boolean(correoGoogle)} {...register('email')} />
          </Campo>

          <Campo etiqueta="Celular" obligatorio error={errors.celular?.message}>
            <Entrada
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={9}
              placeholder="9 dígitos"
              estado={estado('celular')}
              {...register('celular')}
            />
          </Campo>

          {capacidades.datosAcademicos && (
            <CamposAcademicos
              registrar={register}
              tieneTitulo={Boolean(tieneTitulo)}
              errores={errors}
            />
          )}

          {!correoGoogle && <Campo etiqueta="Contraseña" obligatorio error={errors.password?.message} ayuda="Mínimo 8 caracteres.">
            <EntradaContrasena
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              estado={estado('password')}
              {...register('password')}
            />
          </Campo>}

          <div>
            {documento.isError && <Alerta tipo="error">No pudimos cargar el documento de consentimiento.{' '}
              <button type="button" className="font-semibold underline" onClick={() => void documento.refetch()}>Reintentar</button>
            </Alerta>}
            <label className="flex items-start gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={Boolean(acepta && versionMarcada === version)}
                disabled={!documento.isSuccess || documento.isFetching}
                className="mt-0.5 size-4 shrink-0 accent-brand"
                aria-invalid={errors.aceptaPrivacidad ? true : undefined}
                aria-describedby={errors.aceptaPrivacidad ? 'privacidad-error' : undefined}
                {...register('aceptaPrivacidad', { onChange: () => cambiarVersionMarcada(version) })}
              />
              <span>
                {version ? <>He leído y acepto los <EnlaceTerminos version={version} otraPestana /> y el tratamiento de mis datos personales.</> : <>
                He leído y acepto el{' '}
                <a href={CPPP.avisoPrivacidad} target="_blank" rel="noreferrer" className="font-semibold text-brand underline underline-offset-2">
                  aviso de privacidad
                </a>{' '}
                (Ley N.° 29733).</>}
              </span>
            </label>
            {errors.aceptaPrivacidad && (
              <p id="privacidad-error" className="mt-1.5 text-xs text-danger">
                {errors.aceptaPrivacidad.message}
              </p>
            )}
          </div>

          <Boton type="submit" disabled={!documento.isSuccess || documento.isFetching} cargando={isSubmitting} className="h-12 w-full sm:h-10 sm:w-auto sm:self-end">
            Crear cuenta
          </Boton>
        </form>
      </div>
    </PaginaPublica>
  )
}
