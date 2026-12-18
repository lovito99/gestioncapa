import './sala.css'
import { useMutation, useQuery } from '@tanstack/react-query'
import { LogOut, Mic, MicOff, Video, VideoOff } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando } from '@/components/ui/Estados'
import { ApiError, mensajeDeError } from '@/lib/api'
import { fechaConAnio, hora12, horaCorta } from '@/lib/formato'
import { invitados, type CredencialInvitado } from '@/servicios/invitados'
import { conectarSala, type EstadoSala } from '@/servicios/salaJitsi'
import { AvisoGrabacion } from './salaSegura'
import { BotonBarra } from './piezasSala'

const fechaLima = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date(iso))

/** Sala de un invitado sin cuenta: espera la admisión y después ve y escucha la sesión. */
function SalaInvitado({ credencial, alSalir }: { credencial: CredencialInvitado; alSalir: () => void }) {
  const contenedor = useRef<HTMLDivElement>(null)
  const sala = useRef<Awaited<ReturnType<typeof conectarSala>> | null>(null)
  const [medios, cambiarMedios] = useState<EstadoSala | null>(null)
  const [fin, cambiarFin] = useState('')
  const [error, cambiarError] = useState('')
  const demo = !credencial.direccionServidor

  useEffect(() => {
    if (demo) return
    let cancelada = false
    const ignorar = () => undefined
    void conectarSala(credencial, contenedor.current!, ignorar, {
      usuarioIdentificador: credencial.identificador,
      estado: valor => { if (!cancelada) cambiarMedios(valor) },
      participantes: ignorar, mensaje: ignorar, reaccion: ignorar, nivelMicrofono: ignorar,
      moderacion: ignorar,
      fin: motivo => { if (!cancelada) cambiarFin(motivo === 'rechazado' ? 'El instructor no te admitió en esta sesión.' : 'El instructor te retiró de esta sesión.') },
    }, { habilitarMedios: false, politicas: credencial.politicas }).then(conexion => {
      if (cancelada) void conexion.cerrar()
      else sala.current = conexion
    }).catch(() => { if (!cancelada) cambiarError('No pudimos conectarte. Pide un enlace nuevo al instructor.') })
    return () => { cancelada = true; void sala.current?.cerrar().catch(() => undefined); sala.current = null }
  }, [credencial, demo])

  const alternar = (tipo: 'audio' | 'video') => { void sala.current?.alternar(tipo).catch(fallo => cambiarError((fallo as Error).message)) }
  const admitido = medios?.conectada && !fin

  return <section className="flex w-full flex-col gap-3 rounded-xl border border-line bg-white p-5">
    {!admitido && <>
      <h1 className="font-serif text-xl font-bold text-ink">{fin ? 'No estás en la sala' : 'Esperando al instructor'}</h1>
      <p className="text-sm text-muted">{fin || 'Ya pedimos tu ingreso. Entrarás cuando te admitan; no cierres esta ventana.'}</p>
      {demo && <Aviso titulo="Modo demostración">La demo no tiene servidor de video: la admisión ocurre al usar el servidor real.</Aviso>}
    </>}
    {error && <Aviso tipo="error" titulo={error} />}
    <div ref={contenedor} className={admitido ? 'salaMedios min-h-80 rounded-xl bg-visor' : 'hidden'} />
    <div className="flex flex-wrap items-center justify-end gap-3">
      {admitido && <div className="flex gap-3 rounded-xl bg-visor px-3 py-2">
        <BotonBarra etiqueta="Micrófono" activo={medios.microfonoActivo} onClick={() => alternar('audio')} icono={medios.microfonoActivo ? <Mic className="size-5" /> : <MicOff className="size-5" />} />
        <BotonBarra etiqueta="Cámara" activo={medios.camaraActiva} onClick={() => alternar('video')} icono={medios.camaraActiva ? <Video className="size-5" /> : <VideoOff className="size-5" />} />
        <BotonBarra etiqueta="Salir" peligro onClick={alSalir} icono={<LogOut className="size-5" />} />
      </div>}
      {!admitido && <Boton variante="secundario" onClick={alSalir}>Salir</Boton>}
    </div>
  </section>
}

/** Figma 14/12 · «Te invitaron a una clase»: pantalla pública del enlace de invitado. */
export function InvitadoSalaPagina() {
  const { codigo = '' } = useParams()
  return <InvitacionSala key={codigo} codigo={codigo} />
}

function InvitacionSala({ codigo }: { codigo: string }) {
  const [acepta, cambiarAceptacion] = useState(false)
  const [salio, cambiarSalida] = useState(false)
  const [nombre, cambiarNombre] = useState('')
  const ingreso = useMutation({ mutationFn: () => invitados.credencial(codigo, nombre.trim(), acepta), gcTime: 0 })
  const consulta = useQuery({ queryKey: ['invitacion', codigo], queryFn: () => invitados.consultar(codigo), retry: false, enabled: !ingreso.data && !salio, gcTime: 0 })
  const aviso = consulta.data?.grabacionPrevista || (ingreso.error instanceof ApiError && ingreso.error.code === 'AVISO_GRABACION_PENDIENTE')
  const pedir = (evento: FormEvent) => { evento.preventDefault(); ingreso.mutate() }
  const datos = consulta.data

  return (
    <PaginaPublica>
      <main className="mx-auto flex w-full max-w-160 flex-col gap-4 px-4 py-8">
        {salio ? <Aviso titulo="Saliste de la sesión">Para volver, pide un enlace nuevo al instructor.</Aviso>
          : ingreso.data ? <SalaInvitado credencial={ingreso.data} alSalir={() => { cambiarSalida(true); ingreso.reset() }} />
          : consulta.isPending ? <Cargando /> : consulta.isError
          ? <Aviso tipo="error" titulo="No puedes usar este enlace">{mensajeDeError(consulta.error, 'El enlace no es válido.')}</Aviso>
          : <>
            <header>
              <h1 className="font-serif text-2xl font-bold text-ink">Te invitaron a una clase</h1>
              {datos && <p className="text-sm text-muted">{datos.titulo} · {datos.sesion} · {fechaConAnio(fechaLima(datos.inicioProgramado))}, {hora12(horaCorta(datos.inicioProgramado))}</p>}
            </header>
            <form onSubmit={pedir} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5">
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
                Tu nombre y apellidos
                <Entrada value={nombre} onChange={e => cambiarNombre(e.target.value)} required minLength={3} maxLength={120} autoComplete="name" />
              </label>
              <p className="rounded-lg bg-brand-soft p-3 text-sm text-brand">Entrarás a la sala de espera hasta que el instructor te admita. Como invitado no se registra asistencia ni se emite constancia.</p>
              {aviso && <AvisoGrabacion aceptado={acepta} alCambiar={cambiarAceptacion} />}
              {ingreso.isError && <Aviso tipo="error" titulo="No pudimos pedir tu ingreso">{mensajeDeError(ingreso.error, 'Inténtalo otra vez.')}</Aviso>}
              <Boton type="submit" cargando={ingreso.isPending} disabled={nombre.trim().length < 3 || (!!aviso && !acepta)} className="self-end">Pedir ingreso</Boton>
            </form>
          </>}
      </main>
    </PaginaPublica>
  )
}
