import { PromocionesAdmin } from './PromocionesAdmin'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Campo } from '@/components/ui/Campo'
import { Entrada } from '@/components/ui/Entrada'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { EtiquetaEstadoCurso } from '@/components/ui/Etiqueta'
import { mensajeDeError } from '@/lib/api'
import { cursoTieneAulaDemo, modoDemoActivo } from '@/lib/aulaGrabadaDemo'
import { capacidades } from '@/lib/capacidades'
import { cursos, type Curso } from '@/servicios/cursos'
import { ETIQUETA_MODALIDAD } from './formatoCurso'

const accion = 'rounded font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand'
const celda = 'px-4 py-3 align-middle max-sm:block max-sm:px-4 max-sm:py-1'
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

function Acciones({ curso, admin }: { curso: Curso; admin: boolean }) {
  const grabado = curso.modalidad === 'GRABADO'
  const fijo = cursoTieneAulaDemo(curso.id)
  const enlaces = [
    admin && !fijo && { to: `/admin/cursos/${curso.id}/editar`, texto: 'Editar' },
    admin && !grabado && { to: `/admin/cursos/${curso.id}/sesiones`, texto: 'Sesiones' },
    grabado && !modoDemoActivo && { to: `/${admin ? 'admin' : 'instructor'}/cursos/${curso.id}/contenido`, texto: 'Lecciones' },
    capacidades.datosAcademicos && { to: `/cursos/${curso.id}/inscritos`, texto: 'Inscritos' },
  ].filter((e) => !!e)
  if (!enlaces.length) return <span className="text-muted">—</span>
  return <span className="flex flex-wrap gap-x-1.5">
    {enlaces.map((enlace, i) => <span key={enlace.texto} className="flex gap-x-1.5">
      {i > 0 && <span aria-hidden className="text-muted">·</span>}
      <Link to={enlace.to} aria-label={`${enlace.texto} ${curso.titulo}`} className={accion}>{enlace.texto}</Link>
    </span>)}
  </span>
}

/** Figma «Cursos»: el administrador crea, edita y publica; el instructor ve los que tiene asignados. */
export function ListaCursos() {
  const { usuario } = useAuth()
  const admin = usuario?.rol === 'ADMIN'
  const [buscar, cambiarBuscar] = useState('')
  const consulta = useQuery({ queryKey: ['cursos', false], queryFn: () => cursos.listar() })
  const visibles = (consulta.data ?? []).filter((c) => normalizar(c.titulo).includes(normalizar(buscar.trim())))

  return <div className="mx-auto flex max-w-240 flex-col gap-5 px-4 py-6 sm:py-8">
    <header className="flex flex-col gap-1">
      <h1 className="font-serif text-2xl font-bold text-ink">{admin ? 'Cursos' : 'Mis cursos'}</h1>
      <p className="text-sm text-muted">{admin ? 'Crea, edita y publica los cursos.' : 'Los cursos que tienes asignados.'}</p>
    </header>
    {admin && !modoDemoActivo && consulta.isSuccess && <PromocionesAdmin cursos={consulta.data} />}
    <Campo etiqueta="Buscar">
      <Entrada type="search" value={buscar} onChange={(e) => cambiarBuscar(e.target.value)} placeholder="Nombre del curso" maxLength={160} />
    </Campo>
    {consulta.isPending ? <Cargando texto="Cargando cursos…" /> : consulta.isError ? <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los cursos.')} onReintentar={consulta.refetch} /> :
      !visibles.length ? <p role="status" className="text-sm text-muted">{buscar.trim() ? 'Ningún curso coincide con la búsqueda.' : admin ? 'Aún no hay cursos. Crea el primero.' : 'No tienes cursos asignados.'}</p> :
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <table className="w-full text-left text-sm wrap-anywhere max-sm:block">
          <thead className="text-xs tracking-[0.6px] text-muted uppercase max-sm:sr-only">
            <tr>{['Curso', 'Modalidad', 'Inicio', 'Estado', 'Acciones'].map((t) => <th key={t} className="px-4 py-3 font-medium">{t}</th>)}</tr>
          </thead>
          <tbody className="max-sm:block">{visibles.map((curso) => <tr key={curso.id} className="border-t border-line max-sm:block max-sm:py-3">
            <td className={celda}><Link to={`/cursos/${curso.id}`} className="font-medium text-ink hover:underline">{curso.titulo}</Link></td>
            <td className={`${celda} text-muted`}>{ETIQUETA_MODALIDAD[curso.modalidad]}</td>
            <td className={`${celda} text-muted`}>{curso.fechaInicio ? curso.fechaInicio.split('-').reverse().join('/') : 'Sin fecha'}</td>
            <td className={celda}><EtiquetaEstadoCurso estado={curso.estado} /></td>
            <td className={celda}><Acciones curso={curso} admin={admin} /></td>
          </tr>)}</tbody>
        </table>
      </div>}
    {admin && <Link to="/admin/cursos/nuevo" className="inline-flex h-12 items-center justify-center rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-ink sm:h-10 sm:self-end">Nuevo curso</Link>}
  </div>
}
