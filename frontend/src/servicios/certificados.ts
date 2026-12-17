import type { ModalidadCurso } from './modalidadCurso'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export type EstadoCertificado = 'VALIDO' | 'ANULADO' | 'REEMPLAZADO'

/** Datos privados del documento que puede consultar su titular o un administrador. */
export type CertificadoDocumento = {
  plantillaCppp?: boolean
  demo?: boolean
  codigo: string
  estado: EstadoCertificado
  /** Código del certificado vigente cuando este fue reemplazado */
  reemplazadoPor: string | null
  tipo: 'PARTICIPACION' | 'APROBACION'
  nombre: string
  dniEnmascarado: string | null
  curso: string
  modalidad: ModalidadCurso
  horasLectivas: number
  nota?: number
  fechaInicio: string | null
  fechaFin: string | null
  instructorNombre: string
  emitidoEn: string
  /** Reverso del certificado (Figma 5.1). La API aún no lo entrega; ver docs/esp/contratoSprint5Frontend.md */
  temario?: readonly { titulo: string; expositor: string; horas: number }[]
}

export type DocumentoPrograma = Omit<CertificadoDocumento, 'tipo' | 'modalidad' | 'dniEnmascarado' | 'instructorNombre' | 'temario'> & {
  tipo: 'PROGRAMA'
  cursos: { titulo: string; horasLectivas: number }[]
  nota: number
}

export type Documento = CertificadoDocumento | DocumentoPrograma
export type CertificadoPublico = Pick<Documento, 'codigo' | 'estado' | 'reemplazadoPor' | 'tipo' | 'nombre' | 'curso' | 'horasLectivas' | 'emitidoEn' | 'demo'>

export function useDocumentoCertificado(codigo: string, actorId?: string) {
  return useQuery({ queryKey: ['certificadoDocumento', actorId, codigo], queryFn: async () =>
    (await api.get<Documento>(`/certificados/${encodeURIComponent(codigo)}/documento`)).data, enabled: !!actorId, retry: false })
}
export async function descargarCertificado(codigo: string) {
  return (await api.get<Blob>(`/certificados/${encodeURIComponent(codigo)}/archivo`, { responseType: 'blob' })).data
}

/** El código se compara sin espacios y en mayúsculas: así se escribe igual que en el certificado. */
export const normalizarCodigo = (codigo: string) => codigo.trim().toUpperCase().replace(/\s+/g, '')

export function useCertificado(codigo: string | undefined) {
  return useQuery({
    queryKey: ['certificado', codigo],
    queryFn: async () => (await api.get<CertificadoPublico>(`/certificados/${encodeURIComponent(codigo!)}`)).data,
    enabled: !!codigo,
    retry: false,
  })
}

type ProgramaEntrada = { nombre: string; horasMinimas: number; cursos: string[] }
type ProgramaPropio = { codigo: string; nombre: string; horasLectivas: number; nota: number }

export const programas = {
  listar: async () => (await api.get<(ProgramaEntrada & { id: string })[]>('/admin/programas')).data,
  crear: async (datos: ProgramaEntrada) => (await api.post<{ id: string }>('/admin/programas', datos)).data,
  propios: async () => (await api.get<ProgramaPropio[]>('/mis-programas/certificados')).data,
}
