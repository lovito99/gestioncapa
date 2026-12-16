import { VistaFormulario } from '@/components/ui/VistaFormulario'
import { useCallback, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { EnlaceVolver } from '@/components/ui/EnlaceVolver'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Accion, EncabezadoPagina, Tabla } from '@/components/ui/Tabla'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta, horaCorta } from '@/lib/formato'
import { cursos } from '@/servicios/cursos'
import { intentos, type SinIntentos } from '@/servicios/intentos'

const claveDe = (f: SinIntentos) => `${f.evaluacionId}:${f.agremiado.id}`

function estadoDe(fila: SinIntentos) {
  if (fila.aprobado) return <Etiqueta tono="exito">Aprobado</Etiqueta>
  return fila.intentosRestantes > 0 ? <Etiqueta tono="marca">Intento disponible</Etiqueta> : <Etiqueta tono="peligro">Intentos agotados</Etiqueta>
}

function DialogoConceder({ cursoId, fila, onCerrar }: { cursoId: string; fila: SinIntentos; onCerrar: () => void }) {
  const cache = useQueryClient()
  const conceder = useMutation({
    mutationFn: (motivo: string) => intentos.conceder(cursoId, { evaluacionId: fila.evaluacionId, agremiadoId: fila.agremiado.id, motivo }),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: ['intentosAdicionales', cursoId] }); onCerrar() },
  })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    conceder.mutate(String(new FormData(evento.currentTarget).get('motivo')).trim())
  }
  return <VistaFormulario titulo="Intentos de evaluación" seccion="Dar un intento adicional" acciones={<>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    <Boton type="submit" form="conceder-intento" cargando={conceder.isPending}>Conceder intento</Boton>
  </>}>
    <form id="conceder-intento" onSubmit={enviar} className="flex flex-col gap-3 text-sm">
      <p>{fila.agremiado.nombre} usó sus {fila.intentosUsados} intentos en «{fila.evaluacion}».</p>
      <label className="flex flex-col gap-1.5 font-semibold text-ink">
        Motivo *
        <textarea name="motivo" required maxLength={500} rows={3} data-autofocus className="rounded-lg border border-muted-3 p-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-brand-light" />
      </label>
      <p className="text-muted">Queda registrado con tu nombre y la fecha.</p>
      {conceder.isError && <Aviso tipo="error" titulo={mensajeDeError(conceder.error, 'No pudimos conceder el intento.')} />}
    </form>
  </VistaFormulario>
}

/** HU-30 · Figma 14/12: intentos de evaluación y registro de los concedidos. */
export function IntentosPagina() {
  const { id = '' } = useParams()
  const curso = useQuery({ queryKey: ['curso', id], queryFn: () => cursos.obtener(id) })
  const consulta = useQuery({ queryKey: ['intentosAdicionales', id], queryFn: () => intentos.listar(id) })
  const [elegida, elegir] = useState<SinIntentos | null>(null)
  const cerrar = useCallback(() => elegir(null), [])
  const concedidos = (consulta.data ?? []).flatMap(f => f.concedidos.map(c => ({ ...c, agremiado: f.agremiado.nombre })))

  return <section className="mx-auto max-w-300 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    <EnlaceVolver to={`/cursos/${id}`}>Volver al curso</EnlaceVolver>
    {elegida ? <DialogoConceder cursoId={id} fila={elegida} onCerrar={cerrar} /> : <>
    <EncabezadoPagina titulo="Intentos de evaluación" detalle={curso.data?.titulo} />
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los intentos.')} onReintentar={consulta.refetch} /> :
      consulta.data.length === 0 ? <p className="text-sm text-muted">Nadie ha rendido evaluaciones en este curso.</p> : <>
        <Tabla etiqueta="Intentos por colegiado" filas={consulta.data} clave={claveDe} columnas={[
          { titulo: 'Colegiado', celda: f => f.agremiado.nombre, principal: true },
          { titulo: 'Intentos usados', celda: f => `${f.intentosUsados} de ${f.maximo}` },
          { titulo: 'Mejor nota', celda: f => f.mejorNota ?? '—' },
          { titulo: 'Estado', celda: estadoDe },
          { titulo: 'Acciones', celda: f => !f.aprobado && f.intentosRestantes === 0
            ? <Accion etiqueta={`Dar intento adicional a ${f.agremiado.nombre}`} onClick={() => elegir(f)}>Dar intento adicional</Accion> : '—' },
        ]} />
        <h2 className="font-serif text-xl font-bold text-ink">Intentos concedidos</h2>
        {!concedidos.length ? <p className="text-sm text-muted">Todavía no se concedió ninguno.</p> :
          <Tabla etiqueta="Intentos concedidos" filas={concedidos} clave={c => `${c.agremiado}:${c.en}`} columnas={[
            { titulo: 'Colegiado', celda: c => c.agremiado, principal: true },
            { titulo: 'Concedido por', celda: c => c.por },
            { titulo: 'Fecha', celda: c => `${fechaCompleta(c.en)}, ${horaCorta(c.en)}` },
            { titulo: 'Motivo', celda: c => c.motivo },
          ]} />}
      </>}
    </>}
  </section>
}
