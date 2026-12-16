import { VistaFormulario } from '@/components/ui/VistaFormulario'
import { useCallback, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Aviso } from '@/components/ui/Aviso'
import { Boton } from '@/components/ui/Boton'
import { Campo } from '@/components/ui/Campo'
import { Entrada, Selector } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Pestanas } from '@/components/ui/Pestanas'
import { Accion, EncabezadoPagina, Tabla } from '@/components/ui/Tabla'
import { mensajeDeError } from '@/lib/api'
import { fechaCompleta } from '@/lib/formato'
import { soles } from '@/paginas/cursos/reglasCurso'
import { cupones, type Cupon, type CuponEntrada, type Paquete, type PaqueteEntrada, type TipoDescuento } from '@/servicios/cupones'
import { cursos } from '@/servicios/cursos'

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
const descuentoDe = (c: Cupon) => c.tipo === 'MONTO' ? soles(c.valor) : `${c.valor} %`

function estadoDe(c: Cupon) {
  if (c.venceEl < hoy()) return <Etiqueta>Vencido</Etiqueta>
  return c.usosDisponibles > 0 ? <Etiqueta tono="exito">Vigente</Etiqueta> : <Etiqueta tono="advertencia">Agotado</Etiqueta>
}

function FormularioCupon({ cupon, onCerrar }: { cupon: Cupon | null; onCerrar: () => void }) {
  const cache = useQueryClient()
  const [tipo, cambiarTipo] = useState<TipoDescuento>(cupon?.tipo ?? 'PORCENTAJE')
  const guardar = useMutation({
    mutationFn: (entrada: CuponEntrada) => cupones.guardar(cupon?.id ?? null, entrada),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: ['cupones'] }); onCerrar() },
  })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const d = new FormData(evento.currentTarget)
    guardar.mutate({ codigo: String(d.get('codigo')).trim().toUpperCase(), tipo, valor: Number(d.get('valor')), usos: Number(d.get('usos')), venceEl: String(d.get('vence')) })
  }
  return <VistaFormulario titulo={cupon ? 'Editar cupón' : 'Nuevo cupón'} seccion="Datos del cupón" acciones={<>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    <Boton type="submit" form="datos-cupon" cargando={guardar.isPending}>Guardar cupón</Boton>
  </>}>
    <form id="datos-cupon" onSubmit={enviar} className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Código" obligatorio ayuda="De 4 a 20 letras o números."><Entrada name="codigo" defaultValue={cupon?.codigo} required pattern="[A-Za-z0-9]{4,20}" maxLength={20} data-autofocus /></Campo>
      <Campo etiqueta="Tipo de descuento">
        <Selector value={tipo} onChange={e => cambiarTipo(e.target.value as TipoDescuento)}>
          <option value="PORCENTAJE">Porcentaje</option>
          <option value="MONTO">Monto en soles</option>
        </Selector>
      </Campo>
      <Campo etiqueta="Valor"><Entrada name="valor" type="number" defaultValue={cupon?.valor} min={tipo === 'MONTO' ? 0.01 : 1} max={tipo === 'MONTO' ? 100000 : 100} step={tipo === 'MONTO' ? 0.01 : 1} required /></Campo>
      <Campo etiqueta="Vence el"><Entrada name="vence" type="date" defaultValue={cupon?.venceEl} required /></Campo>
      <Campo etiqueta="Cantidad de usos"><Entrada name="usos" type="number" defaultValue={cupon?.usosTotales} min={1} max={10000} required /></Campo>
      {guardar.isError && <Aviso tipo="error" titulo={mensajeDeError(guardar.error, 'No pudimos guardar el cupón.')} />}
    </form>
  </VistaFormulario>
}

function FormularioPaquete({ paquete, onCerrar }: { paquete: Paquete | null; onCerrar: () => void }) {
  const cache = useQueryClient()
  const catalogo = useQuery({ queryKey: ['cursos', 'lista'], queryFn: () => cursos.listar() })
  const publicados = catalogo.data?.filter(c => c.estado === 'PUBLICADO') ?? []
  const guardar = useMutation({
    mutationFn: (entrada: PaqueteEntrada) => cupones.guardarPaquete(paquete?.id ?? null, entrada),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: ['paquetes'] }); onCerrar() },
  })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const d = new FormData(evento.currentTarget)
    guardar.mutate({ nombre: String(d.get('nombre')).trim(), precio: Number(d.get('precio')), cursoIds: [String(d.get('primero')), String(d.get('segundo'))], activo: d.has('activo') })
  }
  const selector = (nombre: string, etiqueta: string, posicion: number) => <Campo etiqueta={etiqueta}>
    <Selector key={publicados.length} name={nombre} defaultValue={paquete?.cursos[posicion]?.id ?? ''} required>
      <option value="">Elige un curso</option>
      {publicados.map(c => <option key={c.id} value={c.id}>{c.titulo}</option>)}
    </Selector>
  </Campo>

  return <VistaFormulario titulo="" seccion={paquete ? 'Editar paquete' : 'Nuevo paquete'} acciones={<>
    <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
    <Boton type="submit" form="datos-paquete" cargando={guardar.isPending}>Guardar paquete</Boton>
  </>}>
    <form id="datos-paquete" onSubmit={enviar} className="flex flex-col gap-3">
      <Campo etiqueta="Nombre del paquete" obligatorio><Entrada name="nombre" defaultValue={paquete?.nombre} required maxLength={120} data-autofocus /></Campo>
      {selector('primero', 'Primer curso', 0)}
      {selector('segundo', 'Segundo curso', 1)}
      <Campo etiqueta="Precio del paquete (S/)"><Entrada name="precio" type="number" defaultValue={paquete?.precio} min={0.01} step={0.01} required /></Campo>
      <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="activo" defaultChecked={paquete?.activo ?? true} className="accent-brand" />Activo en el catálogo</label>
      {guardar.isError && <Aviso tipo="error" titulo={mensajeDeError(guardar.error, 'No pudimos guardar el paquete.')} />}
    </form>
  </VistaFormulario>
}

/** HU-48 · Figma 14/12: cupones y paquetes en pestañas. */
export function CuponesPagina() {
  const [vista, cambiarVista] = useState<'cupones' | 'paquetes'>('cupones')
  const lista = useQuery({ queryKey: ['cupones'], queryFn: cupones.listar })
  const paquetes = useQuery({ queryKey: ['paquetes'], queryFn: cupones.paquetes })
  const [cupon, abrirCupon] = useState<{ actual: Cupon | null } | null>(null)
  const [paquete, abrirPaquete] = useState<{ actual: Paquete | null } | null>(null)
  const cerrarCupon = useCallback(() => abrirCupon(null), [])
  const cerrarPaquete = useCallback(() => abrirPaquete(null), [])
  const enCupones = vista === 'cupones'

  return <section className="mx-auto max-w-300 space-y-5 px-4 py-6 wrap-anywhere sm:py-10">
    {cupon ? <FormularioCupon cupon={cupon.actual} onCerrar={cerrarCupon} /> : <>
    <EncabezadoPagina titulo="Cupones y paquetes" detalle={enCupones ? 'Descuentos para los cursos.' : 'Dos cursos a un solo precio.'}>
      <Boton onClick={() => enCupones ? abrirCupon({ actual: null }) : abrirPaquete({ actual: null })}>{enCupones ? 'Nuevo cupón' : 'Nuevo paquete'}</Boton>
    </EncabezadoPagina>
    <Pestanas etiqueta="Vista" valor={vista} onCambiar={cambiarVista} opciones={[{ valor: 'cupones', texto: 'Cupones' }, { valor: 'paquetes', texto: 'Paquetes' }]} />
    {enCupones
      ? lista.isPending ? <Cargando /> : lista.isError ? <ErrorCarga mensaje={mensajeDeError(lista.error, 'No pudimos cargar los cupones.')} onReintentar={lista.refetch} />
        : <Tabla etiqueta="Cupones" filas={lista.data} clave={c => c.id} columnas={[
          { titulo: 'Código', celda: c => c.codigo, principal: true },
          { titulo: 'Descuento', celda: descuentoDe },
          { titulo: 'Vence', celda: c => fechaCompleta(c.venceEl) },
          { titulo: 'Usos disponibles', celda: c => `${c.usosDisponibles} de ${c.usosTotales}` },
          { titulo: 'Estado', celda: estadoDe },
          { titulo: 'Acciones', celda: c => <Accion etiqueta={`Editar ${c.codigo}`} onClick={() => abrirCupon({ actual: c })}>Editar</Accion> },
        ]} />
      : paquetes.isPending ? <Cargando /> : paquetes.isError ? <ErrorCarga mensaje={mensajeDeError(paquetes.error, 'No pudimos cargar los paquetes.')} onReintentar={paquetes.refetch} />
        : !paquetes.data.length ? <p className="text-sm text-muted">Todavía no hay paquetes.</p>
        : <Tabla etiqueta="Paquetes" filas={paquetes.data} clave={p => p.id} columnas={[
          { titulo: 'Paquete', celda: p => p.nombre, principal: true },
          { titulo: 'Cursos incluidos', celda: p => p.cursos.map(c => c.titulo).join(' + ') },
          { titulo: 'Precio', celda: p => soles(p.precio) },
          { titulo: 'Estado', celda: p => <Etiqueta tono={p.activo ? 'exito' : 'neutro'}>{p.activo ? 'Activo' : 'Inactivo'}</Etiqueta> },
          { titulo: 'Acciones', celda: p => <Accion etiqueta={`Editar ${p.nombre}`} onClick={() => abrirPaquete({ actual: p })}>Editar</Accion> },
        ]} />}
    {!enCupones && paquete && <FormularioPaquete key={paquete.actual?.id ?? 'nuevo'} paquete={paquete.actual} onCerrar={cerrarPaquete} />}
    </>}
  </section>
}
