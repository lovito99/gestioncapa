import { useAuth } from '@/auth/useAuth'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { usePanelInicio } from '@/servicios/inicio'
import type { Usuario } from '@/types/api'
import { InicioAdmin } from './inicio/InicioAdmin'
import { InicioAgremiado } from './inicio/InicioAgremiado'
import { InicioInstructor } from './inicio/InicioInstructor'

/** `lunes 30 de noviembre`, en hora de Lima. */
const textoHoy = () => new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Lima' })
  .format(new Date()).replace(',', '')

function InicioDeUsuario({ usuario }: { usuario: Usuario }) {
  const consulta = usePanelInicio(usuario)
  const nombre = usuario.nombre.split(' ')[0] ?? usuario.nombre
  return <div className="px-4 py-6 sm:px-10 sm:py-8">
    <div className="mx-auto flex w-full max-w-240 flex-col gap-5">
      {consulta.isPending ? <Cargando texto="Cargando tu panel…" /> : consulta.isError ?
        <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar el panel.')} onReintentar={() => void consulta.refetch()} /> :
        consulta.data.rol === 'ADMIN' ? <InicioAdmin datos={consulta.data} hoy={textoHoy()} /> :
        consulta.data.rol === 'INSTRUCTOR' ? <InicioInstructor datos={consulta.data} nombre={nombre} hoy={textoHoy()} /> :
        <InicioAgremiado datos={consulta.data} nombre={nombre} />}
    </div>
  </div>
}

export function InicioPagina() {
  const { usuario } = useAuth()
  return usuario ? <InicioDeUsuario usuario={usuario} /> : null
}
