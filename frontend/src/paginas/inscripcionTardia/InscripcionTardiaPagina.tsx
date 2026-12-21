import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Entrada } from '@/components/ui/Entrada'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta } from '@/lib/formato'
import { textoLimite } from '@/lib/plazoPago'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { cursos } from '@/servicios/cursos'
import { inscripcionTardia, type ColegiadoEncontrado, type FaltaAnterior } from '@/servicios/inscripcionTardia'

const tarjeta = 'flex flex-col gap-3 rounded-xl border border-line bg-white p-4'
const textoHabilitado = (habilitado: boolean | null) =>
  habilitado === false ? 'No habilitado' : habilitado === null ? 'Habilitación por verificar' : 'Colegiado habilitado'

function JustificarFalta({ cursoId, personaId, falta }: { cursoId: string; personaId: string; falta: FaltaAnterior }) {
  const [motivo, cambiarMotivo] = useState('')
  const justificar = useMutation({
    mutationFn: () => inscripcionTardia.justificar(cursoId, personaId, falta.id, motivo.trim()),
  })
  if (justificar.isSuccess) return <Aviso tipo="exito" titulo={`Falta justificada · ${falta.nombre}`} />
  return <form className={tarjeta} onSubmit={evento => { evento.preventDefault(); justificar.mutate() }}>
    <h3 className="font-semibold text-ink">{falta.nombre} · {fechaCompleta(falta.fecha)}</h3>
    <label className="flex flex-col gap-2 text-sm">Motivo de la justificación
      <Entrada required maxLength={500} value={motivo} onChange={evento => cambiarMotivo(evento.target.value)} />
    </label>
    {justificar.isError && <Aviso tipo="error" titulo={mensajeDeError(justificar.error, 'No se pudo justificar la falta.')} />}
    <Boton type="submit" disabled={!motivo.trim()} cargando={justificar.isPending}>Justificar falta</Boton>
  </form>
}

/** Datos del colegiado encontrado y motivo obligatorio para inscribirlo. */
function Confirmacion({ cursoId, persona, pagado, sobrecupo, consultar, alTerminar }: { cursoId: string; persona: ColegiadoEncontrado; pagado: boolean; sobrecupo: boolean; consultar: () => void; alTerminar: () => void }) {
  const [motivo, cambiarMotivo] = useState('')
  const cache = useQueryClient()
  const inscribir = useMutation({
    mutationFn: () => inscripcionTardia.inscribir(cursoId, persona.id, motivo.trim()),
    onSuccess: () => Promise.all([['curso', cursoId], ['cursos'], ['catalogo']].map(queryKey => cache.invalidateQueries({ queryKey }))),
  })

  if (inscribir.isSuccess) return <Aviso tipo="exito" titulo={`Inscripción registrada · ${persona.nombre}`}>
    {inscribir.data.estado === 'PENDIENTE_PAGO' ? 'Se generó su orden de pago.' : 'Ya puede ingresar a las sesiones.'}{' '}
    {inscribir.data.estado === 'EN_CURSO' && <button type="button" onClick={consultar} className="block font-semibold underline">Consultar faltas anteriores</button>}
    <button type="button" onClick={alTerminar} className="font-semibold underline">Inscribir a otro colegiado</button>
  </Aviso>

  if (persona.faltasAnteriores?.length) return <>
    <Aviso titulo={`Faltas anteriores de ${persona.nombre}`}>Las justificaciones dentro del tope del curso se excluyen del porcentaje y no suman horas.</Aviso>
    {persona.faltasAnteriores.map(falta => <JustificarFalta key={falta.id} cursoId={cursoId} personaId={persona.id} falta={falta} />)}
  </>

  if (persona.inscrito) return <Aviso titulo={`Inscripción vigente · ${persona.nombre}`}>
    No hay faltas anteriores pendientes de justificar.
  </Aviso>

  return <form className={tarjeta} onSubmit={evento => { evento.preventDefault(); inscribir.mutate() }}>
    <h2 className="text-sm font-semibold text-ink">{persona.nombre}</h2>
    <p className="text-xs text-muted">DNI {persona.dniParcial} · {textoHabilitado(persona.habilitado)}</p>
    {sobrecupo && <Aviso tipo="advertencia" titulo="Se superará el cupo">Explica en el motivo por qué autorizas esta inscripción adicional.</Aviso>}
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
      Motivo de la inscripción tardía (obligatorio)
      <textarea value={motivo} onChange={e => cambiarMotivo(e.target.value)} required maxLength={500} rows={3}
        className="rounded-lg border border-muted-3 p-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-brand-light" />
    </label>
    <p className="rounded-lg bg-brand-soft p-3 text-sm text-brand">
      {pagado ? 'Curso pagado: se genera su orden de pago. ' : ''}Las sesiones anteriores cuentan como falta y se pueden justificar.
    </p>
    {inscribir.isError && <Aviso tipo="error" titulo="No se pudo inscribir">{mensajeDeError(inscribir.error, 'Inténtalo otra vez.')}</Aviso>}
    <div className="flex justify-end gap-3">
      <Boton type="submit" cargando={inscribir.isPending} disabled={!motivo.trim() || !persona.habilitado}>Inscribir</Boton>
      <Boton variante="secundario" onClick={alTerminar}>Cancelar</Boton>
    </div>
  </form>
}

/** Figma 14/12 · «Inscripción tardía» del instructor: busca por DNI y confirma con motivo. */
export function InscripcionTardiaPagina() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const curso = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id) })
  const [dni, cambiarDni] = useState('')
  const buscar = useMutation({ mutationFn: () => inscripcionTardia.buscar(id, dni) })
  const enviar = (evento: FormEvent) => { evento.preventDefault(); buscar.mutate() }
  const datos = curso.data
  const pagado = datos?.modalidadCobro ? datos.modalidadCobro === 'PREVIO' : Boolean(datos?.costo)
  const cierre = datos?.cierreInscripciones
  const administrador = usuario?.rol === 'ADMIN'
  if (curso.isPending) return <Cargando texto="Cargando curso…" />
  if (curso.isError) return <ErrorCarga mensaje={mensajeDeError(curso.error, 'No pudimos cargar el curso.')} onReintentar={curso.refetch} />

  return (
    <div className="mx-auto flex max-w-140 flex-col gap-4 px-4 py-8">
      <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
      <header>
        <h1 className="font-serif text-2xl font-bold text-ink">Inscripción tardía</h1>
        {datos && <p className="text-sm text-muted">
          {datos.titulo}{cierre && ` · Las inscripciones ${datos.inscripcionesCerradas ? 'cerraron' : 'cierran'} el ${textoLimite(cierre)}`}
        </p>}
      </header>
      {!datos?.inscripcionesCerradas ? <Aviso titulo="Inscripciones abiertas">El colegiado aún puede inscribirse directamente.</Aviso> : <>
        <form onSubmit={enviar} className={tarjeta}>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
            DNI del colegiado
            <Entrada value={dni} onChange={e => { cambiarDni(e.target.value.replace(/\D/g, '').slice(0, 8)); buscar.reset() }}
              inputMode="numeric" placeholder="Ingresa 8 dígitos" />
          </label>
          <Boton type="submit" variante="secundario" className="self-end text-brand ring-brand" cargando={buscar.isPending} disabled={dni.length !== 8}>Buscar</Boton>
        </form>
        {buscar.isError && <Aviso tipo="advertencia" titulo={mensajeDeError(buscar.error, 'No pudimos buscar al colegiado.')} />}
        {buscar.data && <Confirmacion key={buscar.data.id} cursoId={id} persona={buscar.data} pagado={pagado}
          sobrecupo={administrador && datos.cuposDisponibles === 0} consultar={() => buscar.mutate()} alTerminar={() => { buscar.reset(); cambiarDni('') }} />}
      </>}
    </div>
  )
}
