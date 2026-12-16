import { VistaFormulario } from '@/components/ui/VistaFormulario'
import { useCallback, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { useAuth } from '@/auth/useAuth'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Dialogo } from '@/components/ui/Dialogo'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Accion, EncabezadoPagina, Tabla } from '@/components/ui/Tabla'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta } from '@/lib/formato'
import { cursos } from '@/servicios/cursos'
import { programas, type CriterioPrograma, type Programa, type ProgramaEntrada } from '@/servicios/programas'

function FormularioPrograma({ programa, onCerrar }: { programa: Programa | null; onCerrar: () => void }) {
  const cache = useQueryClient()
  const catalogo = useQuery({ queryKey: ['cursos', 'lista'], queryFn: () => cursos.listar() })
  const guardar = useMutation({
    mutationFn: (entrada: ProgramaEntrada) => programas.guardar(programa?.id ?? null, entrada),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: ['programas'] }); onCerrar() },
  })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const d = new FormData(evento.currentTarget)
    guardar.mutate({ nombre: String(d.get('nombre')).trim(), horasMinimas: Number(d.get('horas')), cursoIds: d.getAll('curso').map(String), criterio: d.get('criterio') as CriterioPrograma })
  }
  return <VistaFormulario titulo={programa ? 'Editar programa' : 'Nuevo programa'} seccion="Datos del programa" acciones={<>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    <Boton type="submit" form="datos-programa" cargando={guardar.isPending}>Guardar programa</Boton>
  </>}>
    <form id="datos-programa" onSubmit={enviar} className="flex flex-col gap-3">
      <Campo etiqueta="Nombre del programa" obligatorio><Entrada name="nombre" defaultValue={programa?.nombre} required maxLength={160} data-autofocus /></Campo>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold text-ink">Cursos del programa *</legend>
        {catalogo.data?.filter(c => c.estado === 'PUBLICADO').map(c => <label key={c.id} className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="curso" value={c.id} defaultChecked={programa?.cursos.some(p => p.id === c.id)} className="accent-brand" />{c.titulo}
        </label>)}
      </fieldset>
      <Campo etiqueta="Se certifica al" ayuda="La otra opción es completar todos los cursos.">
        <Selector name="criterio" defaultValue={programa?.criterio ?? 'HORAS'}>
          <option value="HORAS">Alcanzar las horas mínimas</option>
          <option value="TODOS">Completar todos los cursos</option>
        </Selector>
      </Campo>
      <Campo etiqueta="Horas mínimas"><Entrada name="horas" type="number" defaultValue={programa?.horasMinimas} min={1} max={2000} required /></Campo>
      {guardar.isError && <Aviso tipo="error" titulo={mensajeDeError(guardar.error, 'No pudimos guardar el programa.')} />}
    </form>
  </VistaFormulario>
}

function DialogoAvance({ programa, onCerrar }: { programa: Programa; onCerrar: () => void }) {
  const consulta = useQuery({ queryKey: ['programas', programa.id, 'avance'], queryFn: () => programas.avance(programa.id) })
  return <Dialogo abierto onCerrar={onCerrar} titulo="Avance del programa" acciones={<Boton variante="secundario" onClick={onCerrar} data-autofocus>Cerrar</Boton>}>
    <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto text-sm">
      <p className="text-muted">{programa.nombre}</p>
      {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje="No pudimos cargar el avance." onReintentar={consulta.refetch} />
        : !consulta.data.length ? <p>Todavía no hay colegiados en sus cursos.</p>
        : <ul className="divide-y divide-line">{consulta.data.map(fila => <li key={fila.agremiado.id} className="flex items-center justify-between gap-2 py-2">
          <span>{fila.agremiado.nombre}<span className="block text-xs text-muted">{fila.horasAprobadas} de {programa.horasMinimas} horas</span></span>
          <Etiqueta tono={fila.completado ? 'exito' : 'advertencia'}>{fila.completado ? 'Completado' : 'En curso'}</Etiqueta>
        </li>)}</ul>}
    </div>
  </Dialogo>
}

function GestionProgramas({ lista }: { lista: Programa[] }) {
  const [formulario, abrir] = useState<{ actual: Programa | null } | null>(null)
  const [avance, verAvance] = useState<Programa | null>(null)
  const cerrarFormulario = useCallback(() => abrir(null), [])
  const cerrarAvance = useCallback(() => verAvance(null), [])
  if (formulario) return <FormularioPrograma programa={formulario.actual} onCerrar={cerrarFormulario} />
  return <>
    <EncabezadoPagina titulo="Programas" detalle="Varios cursos con un certificado propio.">
      <Boton onClick={() => abrir({ actual: null })}>Nuevo programa</Boton>
    </EncabezadoPagina>
    <Tabla etiqueta="Programas" filas={lista} clave={p => p.id} columnas={[
      { titulo: 'Programa', celda: p => p.nombre, principal: true },
      { titulo: 'Cursos', celda: p => p.cursos.length },
      { titulo: 'Horas mínimas', celda: p => p.horasMinimas },
      { titulo: 'Certificados emitidos', celda: p => p.certificadosEmitidos },
      { titulo: 'Acciones', celda: p => <>
        <Accion etiqueta={`Editar ${p.nombre}`} onClick={() => abrir({ actual: p })}>Editar</Accion>
        <Accion etiqueta={`Ver avance de ${p.nombre}`} onClick={() => verAvance(p)}>Ver avance</Accion>
      </> },
    ]} />
    {avance && <DialogoAvance programa={avance} onCerrar={cerrarAvance} />}
  </>
}

/** Certificado obtenido: código QR de verificación y descarga. */
function CertificadoPrograma({ programa, certificado }: { programa: Programa; certificado: NonNullable<Programa['certificado']> }) {
  const descargar = useMutation({ mutationFn: () => programas.descargar(programa.id) })
  return <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-white p-5">
    <div className="flex items-center gap-2"><h3 className="font-serif text-xl font-bold text-ink">Certificado del programa</h3><Etiqueta tono="exito">Emitido</Etiqueta></div>
    <p className="text-sm text-muted">Completado el {fechaCompleta(certificado.completadoEn)}</p>
    <QRCodeSVG value={`${window.location.origin}/verificar/${encodeURIComponent(certificado.codigo)}`} size={128} title="Código QR del certificado" />
    <p className="text-sm text-ink">{programa.nombre} · {programa.horasAprobadas} horas</p>
    <p className="text-xs text-muted">El QR permite verificar este certificado.</p>
    <Boton onClick={() => descargar.mutate()} cargando={descargar.isPending}>Descargar certificado</Boton>
    {descargar.isError && <Aviso tipo="error" titulo={mensajeDeError(descargar.error, 'No pudimos descargar el certificado.')} />}
  </div>
}

function MiAvance({ programa }: { programa: Programa }) {
  const porcentaje = Math.min(100, Math.round(programa.horasAprobadas / programa.horasMinimas * 100))
  return <section aria-label={programa.nombre} className="space-y-3">
    <header>
      <h2 className="font-serif text-xl font-bold text-ink">{programa.nombre}</h2>
      <p className="text-sm text-muted">Llevas {programa.horasAprobadas} de {programa.horasMinimas} horas.</p>
    </header>
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5">
      <h3 className="font-serif text-lg font-bold text-ink">Tu avance</h3>
      <div role="progressbar" aria-label="Horas aprobadas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje} className="h-2 overflow-hidden rounded bg-line">
        <div className="h-full rounded bg-brand" style={{ width: `${porcentaje}%` }} />
      </div>
      <Tabla etiqueta={`Cursos de ${programa.nombre}`} filas={programa.cursos} clave={c => c.id} columnas={[
        { titulo: 'Curso', celda: c => c.titulo, principal: true },
        { titulo: 'Horas', celda: c => c.horas },
        { titulo: 'Estado', celda: c => <Etiqueta tono={c.aprobado ? 'exito' : 'advertencia'}>{c.aprobado ? 'Completado' : 'Pendiente'}</Etiqueta> },
      ]} />
    </div>
    {programa.certificado && <CertificadoPrograma programa={programa} certificado={programa.certificado} />}
  </section>
}

/** HU-46 · Figma 14/12: gestión del administrador y avance del colegiado. */
export function ProgramasPagina() {
  const esAdmin = useAuth().usuario?.rol === 'ADMIN'
  const consulta = useQuery({ queryKey: ['programas', esAdmin], queryFn: programas.listar, retry: false })

  return <section className="mx-auto max-w-300 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    {!esAdmin && <EncabezadoPagina titulo="Programas de especialización" detalle="Varios cursos con un certificado propio." />}
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los programas.')} onReintentar={consulta.refetch} />
      : esAdmin ? <GestionProgramas lista={consulta.data} />
      : !consulta.data.length ? <p className="text-sm text-muted">Todavía no hay programas.</p>
      : consulta.data.map(programa => <MiAvance key={programa.id} programa={programa} />)}
  </section>
}
