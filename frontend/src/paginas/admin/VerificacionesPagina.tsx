import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Aviso } from '@/components/ui/Aviso'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Accion, EncabezadoPagina, Tabla } from '@/components/ui/Tabla'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta, horaCorta } from '@/lib/formato'
import { verificaciones } from '@/servicios/verificaciones'

/** HU-33 · Figma 14/12: inscripciones por verificar porque el padrón no respondió. */
export function VerificacionesPagina() {
  const cache = useQueryClient()
  const consulta = useQuery({ queryKey: ['verificaciones'], queryFn: verificaciones.pendientes })
  const refrescar = () => cache.invalidateQueries({ queryKey: ['verificaciones'] })
  const resolver = useMutation({
    mutationFn: ({ id, resultado }: { id: string; resultado: 'HABILITADO' | 'NO_HABILITADO' }) => verificaciones.resolver(id, resultado),
    onSettled: refrescar,
  })
  const reintentar = useMutation({ mutationFn: verificaciones.reintentar, onSettled: refrescar })
  const fallo = resolver.error ?? reintentar.error
  const ocupado = resolver.isPending || reintentar.isPending

  return <section className="mx-auto max-w-300 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    <EncabezadoPagina titulo="Inscripciones por verificar" detalle="La base de afiliados no respondió al inscribirse." />
    {fallo && <Aviso tipo="error" titulo={mensajeDeError(fallo, 'No pudimos guardar la revisión.')} />}
    {reintentar.data && !reintentar.data.resuelta && <Aviso tipo="advertencia" titulo="La base de afiliados sigue sin responder" />}
    {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar la bandeja.')} onReintentar={consulta.refetch} /> :
      !consulta.data.length ? <p className="text-sm text-muted">No hay verificaciones pendientes.</p> :
        <Tabla etiqueta="Inscripciones por verificar" filas={consulta.data} clave={v => v.id} columnas={[
          { titulo: 'Colegiado', celda: v => v.agremiado.nombre, principal: true },
          { titulo: 'DNI', celda: v => v.agremiado.dniEnmascarado },
          { titulo: 'Curso', celda: v => v.curso.titulo },
          { titulo: 'Fecha de consulta', celda: v => `${fechaCompleta(v.verificadoEn)}, ${horaCorta(v.verificadoEn)}` },
          { titulo: 'Resultado', celda: () => <Etiqueta tono="advertencia">Sin respuesta</Etiqueta> },
          { titulo: 'Acciones', celda: v => <>
            <Accion deshabilitada={ocupado} etiqueta={`Aprobar a ${v.agremiado.nombre}`} onClick={() => resolver.mutate({ id: v.id, resultado: 'HABILITADO' })}>Aprobar</Accion>
            <Accion deshabilitada={ocupado} etiqueta={`Rechazar a ${v.agremiado.nombre}`} onClick={() => resolver.mutate({ id: v.id, resultado: 'NO_HABILITADO' })}>Rechazar</Accion>
            <Accion deshabilitada={ocupado} etiqueta={`Reintentar la consulta de ${v.agremiado.nombre}`} onClick={() => reintentar.mutate(v.id)}>Reintentar</Accion>
          </> },
        ]} />}
  </section>
}
