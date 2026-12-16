import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { VistaFormulario } from '@/components/ui/VistaFormulario'
import { mensajeDeError } from '@/lib/api'
import { fechaConAnio, hora12 } from '@/lib/formato'
import { cursos, type DetalleCurso, type SesionCurso, type SesionEntrada } from '@/servicios/cursos'

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))
const texto = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

/** La sesión tal como está, con la nueva fecha y hora; conserva su duración. */
function reprogramada(sesion: SesionCurso, fecha: string, horaInicio: string): SesionEntrada {
  const fin = Math.min(minutos(horaInicio) + minutos(sesion.horaFin) - minutos(sesion.horaInicio), 23 * 60 + 59)
  const { nombre, lugar, modalidad, sede, aula, encargadoId, qrRotatorio, sala } = sesion
  return {
    nombre, fecha, horaInicio, horaFin: texto(fin), lugar, modalidad,
    ...(sede && { sede }), ...(aula && { aula }), ...(encargadoId && { encargadoId }),
    ...(typeof qrRotatorio === 'boolean' && { qrRotatorio }), ...(sala && { sala }),
  }
}

/** HU-24 · Figma 14/12: «Reprogramar la sesión» con solo la nueva fecha y hora. */
export function ReprogramarSesion({ curso, sesion, nombre, onCerrar }: { curso: DetalleCurso; sesion: SesionCurso; nombre: string; onCerrar: () => void }) {
  const [fecha, cambiarFecha] = useState(sesion.fecha)
  const [hora, cambiarHora] = useState(sesion.horaInicio)
  const cache = useQueryClient()
  const guardar = useMutation({
    mutationFn: () => cursos.editarSesion(sesion.id, { ...reprogramada(sesion, fecha, hora), cursoId: curso.id, instructorId: curso.instructorId }),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: ['curso', curso.id] }); onCerrar() },
  })
  const sinCambios = fecha === sesion.fecha && hora === sesion.horaInicio
  const enviar = (evento: FormEvent) => { evento.preventDefault(); guardar.mutate() }

  return (
    <VistaFormulario titulo="Sesiones del curso" detalle={curso.titulo} seccion={`Reprogramar la ${nombre}`} acciones={<>
      <Boton variante="secundario" onClick={onCerrar}>Volver</Boton>
      <Boton type="submit" form="reprogramar-sesion" cargando={guardar.isPending} disabled={sinCambios}>Guardar y avisar</Boton>
    </>}>
      <form id="reprogramar-sesion" onSubmit={enviar} className="flex flex-col gap-3">
        <p className="text-sm text-muted">Fecha actual: {fechaConAnio(sesion.fecha)}, {hora12(sesion.horaInicio)}. La asistencia ya registrada se conserva.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Nueva fecha" obligatorio><Entrada type="date" required value={fecha} onChange={e => cambiarFecha(e.target.value)} /></Campo>
          <Campo etiqueta="Nueva hora" obligatorio><Entrada type="time" required value={hora} onChange={e => cambiarHora(e.target.value)} /></Campo>
        </div>
        {guardar.isError && <Aviso tipo="error" titulo={mensajeDeError(guardar.error, 'No pudimos reprogramar la sesión.')}>Elige otra fecha u hora.</Aviso>}
        <Link to={`/admin/cursos/${curso.id}/sesiones/${sesion.id}/editar`} className="w-fit text-sm font-semibold text-brand underline">Cambiar lugar o modalidad</Link>
      </form>
    </VistaFormulario>
  )
}
