import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { CamposAcademicos } from '@/components/CamposAcademicos'
import { Alerta } from '@/components/ui/Alerta'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { esquemaAcademico, sinNumeroSobrante, type DatosAcademicos } from '@/lib/academico'
import { esApiError, mensajeDeError } from '@/lib/api'
import { cuenta, type Perfil } from '@/servicios/cuenta'

type Valores = DatosAcademicos & { celular: string; email: string; password: string }

const CAMPOS_ACADEMICOS = ['gradoAcademico', 'especialidad', 'tieneTitulo', 'numeroTitulo'] as const
const SIN_CAMBIOS = 'No hay cambios por guardar.'
const tarjeta = 'rounded-xl border border-line bg-white p-5 sm:p-6'
const titulo = 'mb-4 font-serif text-xl font-bold text-ink'

const iniciales = (perfil: Perfil): Valores => ({
  celular: perfil.celular ?? '',
  email: perfil.email,
  password: '',
  gradoAcademico: perfil.gradoAcademico ?? ('' as DatosAcademicos['gradoAcademico']),
  especialidad: perfil.especialidad ?? '',
  tieneTitulo: perfil.tieneTitulo ?? false,
  numeroTitulo: perfil.numeroTitulo ?? '',
})

/**
 * «Mi perfil»: un solo «Guardar cambios» para contacto y datos académicos. Cada dato tiene su propia
 * ruta en la API, así que solo se envía lo que cambió y se informa lo que sí quedó guardado.
 */
export function FormularioPerfil({ perfil, academico, alGuardar }: {
  perfil: Perfil
  academico: boolean
  alGuardar: (perfil: Perfil) => void
}) {
  const [aviso, setAviso] = useState('')
  const [fallo, setFallo] = useState('')
  const { control, register, handleSubmit, reset, setError, clearErrors, formState: { errors, isSubmitting, dirtyFields } } =
    useForm<Valores>({ defaultValues: iniciales(perfil) })
  const [tieneTitulo, email] = useWatch({ control, name: ['tieneTitulo', 'email'] })
  const cambiaCorreo = (email ?? '').trim().toLowerCase() !== perfil.email.toLowerCase()

  const guardar = handleSubmit(async valores => {
    setAviso('')
    setFallo('')
    clearErrors()
    const celular = valores.celular.replace(/\s/g, '')
    const cambiaCelular = celular !== (perfil.celular ?? '')
    const cambiaAcademico = academico && CAMPOS_ACADEMICOS.some(campo => dirtyFields[campo])
    const datos = esquemaAcademico.safeParse({
      gradoAcademico: valores.gradoAcademico, especialidad: valores.especialidad,
      tieneTitulo: valores.tieneTitulo, numeroTitulo: valores.numeroTitulo,
    })
    let valido = true
    const marcar = (campo: keyof Valores, mensaje: string) => { setError(campo, { message: mensaje }); valido = false }
    if (cambiaCelular && !/^9\d{8}$/.test(celular)) marcar('celular', 'Ingresa un celular de 9 dígitos que empiece con 9.')
    if (cambiaCorreo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valores.email.trim())) marcar('email', 'Ingresa un correo válido.')
    if (cambiaCorreo && perfil.tieneContrasena && !valores.password) marcar('password', 'Ingresa tu contraseña actual para cambiar el correo.')
    if (cambiaAcademico && !datos.success)
      for (const problema of datos.error.issues) marcar(problema.path[0] as keyof Valores, problema.message)
    if (!valido) return
    if (!cambiaCelular && !cambiaCorreo && !cambiaAcademico) return setAviso(SIN_CAMBIOS)

    let actual = perfil
    const guardados: string[] = []
    try {
      if (cambiaCelular) {
        actual = await cuenta.editarTelefono(celular)
        guardados.push('Tu número de celular se actualizó.')
      }
      if (cambiaAcademico && datos.success) {
        actual = await cuenta.editarAcademico(sinNumeroSobrante(datos.data))
        guardados.push('Tus datos académicos se actualizaron.')
      }
      if (cambiaCorreo) {
        await cuenta.solicitarCorreo(valores.email.trim(), perfil.tieneContrasena ? valores.password : undefined)
        guardados.push('Te enviamos un enlace al nuevo correo. Tu dirección actual sigue vigente hasta que lo confirmes.')
      }
      alGuardar(actual)
      reset(iniciales(actual))
      setAviso(guardados.join(' '))
    } catch (error) {
      // Lo que ya se guardó deja de figurar como pendiente; lo demás se conserva escrito
      alGuardar(actual)
      setAviso(guardados.join(' '))
      setFallo(mensajeDeError(error, 'No pudimos guardar el cambio. Intenta de nuevo.'))
      if (esApiError(error)) for (const [campo, mensaje] of Object.entries(error.fields)) setError(campo as keyof Valores, { message: mensaje })
    }
  })

  const estado = (campo: keyof Valores) => (errors[campo] ? 'error' : 'normal')

  return <>
    <form noValidate onSubmit={guardar} className="space-y-6">
      {aviso && (aviso === SIN_CAMBIOS ? <p role="status" className="text-sm text-muted">{aviso}</p>
        : <Aviso tipo="exito" titulo="Cambios guardados">{aviso}</Aviso>)}
      <section aria-labelledby="datos-personales" className={tarjeta}>
        <h2 id="datos-personales" className={titulo}>Datos personales</h2>
        <div className="space-y-4">
          <Campo etiqueta="Nombres y apellidos" ayuda="Solo el administrador puede cambiarlo.">
            <Entrada value={perfil.nombre} disabled readOnly className="bg-surface-3 text-muted" />
          </Campo>
          <Campo etiqueta="DNI">
            <Entrada value={perfil.dni ?? 'Sin registrar'} disabled readOnly className="bg-surface-3 text-muted" />
          </Campo>
          <Campo etiqueta="Correo electrónico" error={errors.email?.message}
            ayuda={cambiaCorreo ? 'Te enviaremos un enlace para confirmar la nueva dirección.' : undefined}>
            <Entrada type="email" autoComplete="email" maxLength={180} estado={estado('email')} {...register('email')} />
          </Campo>
          {cambiaCorreo && perfil.tieneContrasena && <Campo etiqueta="Contraseña actual" obligatorio error={errors.password?.message}>
            <Entrada type="password" autoComplete="current-password" estado={estado('password')} {...register('password')} />
          </Campo>}
          <Campo etiqueta="Celular" error={errors.celular?.message} ayuda="9 dígitos. Empieza con 9.">
            <Entrada autoComplete="tel-national" inputMode="numeric" maxLength={11} estado={estado('celular')} {...register('celular')} />
          </Campo>
        </div>
      </section>

      {academico && <section aria-label="Datos académicos" className={tarjeta}>
        <CamposAcademicos registrar={register} tieneTitulo={tieneTitulo} errores={errors}
          className="[&>legend]:font-serif [&>legend]:text-xl [&>legend]:font-bold" />
      </section>}

      {perfil.tieneContrasena && <CambiarContrasena email={perfil.email} />}

      {fallo && <Alerta tipo="error">{fallo}</Alerta>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" className="bg-transparent text-brand ring-0 hover:bg-brand-soft" disabled={isSubmitting}
          onClick={() => { reset(iniciales(perfil)); setAviso(''); setFallo('') }}>Cancelar</Boton>
        <Boton type="submit" cargando={isSubmitting}>Guardar cambios</Boton>
      </div>
    </form>
  </>
}

/** La contraseña se cambia con el mismo enlace por correo que la recuperación. */
function CambiarContrasena({ email }: { email: string }) {
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [fallo, setFallo] = useState('')

  async function pedir() {
    setOcupado(true)
    setAviso('')
    setFallo('')
    try {
      await cuenta.recuperar(email)
      setAviso(`Te enviamos un enlace a ${email} para cambiar tu contraseña.`)
    } catch (error) {
      setFallo(mensajeDeError(error, 'No pudimos enviar el enlace. Intenta de nuevo.'))
    } finally {
      setOcupado(false)
    }
  }

  return <section aria-labelledby="seguridad" className={tarjeta}>
    <h2 id="seguridad" className={titulo}>Seguridad</h2>
    <Boton variante="secundario" className="text-brand ring-brand" cargando={ocupado} onClick={() => void pedir()}>Cambiar contraseña</Boton>
    {aviso && <p role="status" className="mt-3 text-sm text-success">{aviso}</p>}
    {fallo && <p role="alert" className="mt-3 text-sm text-danger">{fallo}</p>}
  </section>
}
