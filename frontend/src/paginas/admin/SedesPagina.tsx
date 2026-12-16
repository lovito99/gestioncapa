import { VistaFormulario } from '@/components/ui/VistaFormulario'
import { useCallback, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Accion, EncabezadoPagina, Tabla } from '@/components/ui/Tabla'
import { mensajeDeError } from '@/lib/api'
import { fechaConAnio, hora12 } from '@/lib/formato'
import { sedes, type Sede, type SedeEntrada } from '@/servicios/sedes'

const entradaDe = ({ nombre, provincia, direccion, referencia, activa }: Sede): SedeEntrada => ({ nombre, provincia, direccion, referencia, activa })

function useGuardarSede(alGuardar: () => void) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: ({ id, entrada }: { id: string | null; entrada: SedeEntrada }) => sedes.guardar(id, entrada),
    onSuccess: async () => { alGuardar(); await cache.invalidateQueries({ queryKey: ['sedes'] }) },
  })
}

/** «Nueva sede» y «Editar sede». */
function FormularioSede({ sede, onCerrar }: { sede: Sede | null; onCerrar: () => void }) {
  const guardar = useGuardarSede(onCerrar)
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const texto = (campo: string) => String(datos.get(campo)).trim()
    guardar.mutate({ id: sede?.id ?? null, entrada: { nombre: texto('nombre'), provincia: texto('provincia'), direccion: texto('direccion'), referencia: texto('referencia'), activa: sede?.activa ?? true } })
  }
  return <VistaFormulario titulo={sede ? 'Editar sede' : 'Nueva sede'} detalle="Registra un lugar para las sesiones presenciales." seccion="Datos de la sede" acciones={<>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    <Boton type="submit" form="datos-sede" cargando={guardar.isPending}>Guardar sede</Boton>
  </>}>
    <form id="datos-sede" onSubmit={enviar} className="flex flex-col gap-3">
      <Campo etiqueta="Nombre de la sede" obligatorio><Entrada name="nombre" defaultValue={sede?.nombre} required maxLength={120} data-autofocus /></Campo>
      <Campo etiqueta="Provincia" obligatorio><Entrada name="provincia" defaultValue={sede?.provincia} required maxLength={60} /></Campo>
      <Campo etiqueta="Dirección"><Entrada name="direccion" defaultValue={sede?.direccion} maxLength={160} /></Campo>
      <Campo etiqueta="Referencia (opcional)"><Entrada name="referencia" defaultValue={sede?.referencia} maxLength={160} placeholder="Ejemplo: frente a la plaza principal" /></Campo>
      {guardar.isError && <Aviso tipo="error" titulo={mensajeDeError(guardar.error, 'No pudimos guardar la sede.')} />}
    </form>
  </VistaFormulario>
}

/** Una sede con sesiones futuras no se desactiva: se listan para cambiarles la sede. */
function SesionesPendientes({ sede, onCerrar }: { sede: Sede; onCerrar: () => void }) {
  const consulta = useQuery({ queryKey: ['sedes', sede.id, 'sesiones'], queryFn: () => sedes.sesionesFuturas(sede.id) })
  return <VistaFormulario titulo="Sedes" detalle="Lugares donde se dictan las sesiones presenciales." seccion={`No se puede desactivar «${sede.nombre}»`}
    acciones={<Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>}>
    <div className="flex flex-col gap-3 text-sm">
      <Aviso tipo="advertencia" titulo={`Tiene ${sede.sesionesFuturas} ${sede.sesionesFuturas === 1 ? 'sesión futura' : 'sesiones futuras'}`}>
        Cambia la sede de esas sesiones y vuelve a intentarlo.
      </Aviso>
      {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje="No pudimos cargar las sesiones." onReintentar={consulta.refetch} />
        : <ul className="divide-y divide-line">{consulta.data.map(s => <li key={s.claseId} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span>{s.curso} · {s.sesion}<span className="block text-xs text-muted">{fechaConAnio(s.fecha)}, {hora12(s.horaInicio)}</span></span>
          <Link className="font-semibold text-brand underline" to={s.cursoId ? `/admin/cursos/${s.cursoId}/sesiones/${s.claseId}/editar` : `/admin/clases/${s.claseId}/editar`}>Cambiar sede</Link>
        </li>)}</ul>}
    </div>
  </VistaFormulario>
}

/** HU-21 · Figma 14/12: tabla de sedes. */
export function SedesPagina() {
  const consulta = useQuery({ queryKey: ['sedes'], queryFn: sedes.listar })
  const [formulario, abrirFormulario] = useState<{ sede: Sede | null } | null>(null)
  const [bloqueada, bloquear] = useState<Sede | null>(null)
  const cerrarFormulario = useCallback(() => abrirFormulario(null), [])
  const cerrarBloqueo = useCallback(() => bloquear(null), [])
  const cambiar = useGuardarSede(() => undefined)
  const alternar = (sede: Sede) => sede.activa && sede.sesionesFuturas > 0
    ? bloquear(sede)
    : cambiar.mutate({ id: sede.id, entrada: { ...entradaDe(sede), activa: !sede.activa } })

  return <section className="mx-auto max-w-300 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    {formulario ? <FormularioSede sede={formulario.sede} onCerrar={cerrarFormulario} />
    : bloqueada ? <SesionesPendientes sede={bloqueada} onCerrar={cerrarBloqueo} />
    : <>
    <EncabezadoPagina titulo="Sedes" detalle="Lugares donde se dictan las sesiones presenciales.">
      <Boton onClick={() => abrirFormulario({ sede: null })}>Nueva sede</Boton>
    </EncabezadoPagina>
    {cambiar.isError && <Aviso tipo="error" titulo={mensajeDeError(cambiar.error, 'No pudimos cambiar la sede.')} />}
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar las sedes.')} onReintentar={consulta.refetch} /> :
      <Tabla etiqueta="Sedes" filas={consulta.data} clave={s => s.id} columnas={[
        { titulo: 'Sede', celda: s => s.nombre, principal: true },
        { titulo: 'Provincia', celda: s => s.provincia },
        { titulo: 'Dirección', celda: s => s.direccion || '—' },
        { titulo: 'Sesiones futuras', celda: s => s.sesionesFuturas },
        { titulo: 'Estado', celda: s => <Etiqueta tono={s.activa ? 'exito' : 'neutro'}>{s.activa ? 'Activa' : 'Inactiva'}</Etiqueta> },
        { titulo: 'Acciones', celda: s => <>
          <Accion etiqueta={`Editar ${s.nombre}`} onClick={() => abrirFormulario({ sede: s })}>Editar</Accion>
          <Accion etiqueta={`${s.activa ? 'Desactivar' : 'Activar'} ${s.nombre}`} onClick={() => alternar(s)}>{s.activa ? 'Desactivar' : 'Activar'}</Accion>
        </> },
      ]} />}
    </>}
  </section>
}
