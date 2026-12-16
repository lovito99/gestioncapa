import { api } from '@/lib/api'

/** HU-15 · Categorías y etiquetas que administra el CPPP. */
export type Clasificacion = { id: string; nombre: string; tipo: 'CATEGORIA' | 'ETIQUETA'; cursos: number }

const ruta = (id: string) => `/categorias/${encodeURIComponent(id)}`

export const categorias = {
  listar: async () => (await api.get<Clasificacion[]>('/categorias')).data,
  crear: async (entrada: Pick<Clasificacion, 'nombre' | 'tipo'>) => (await api.post<Clasificacion>('/categorias', entrada)).data,
  renombrar: async (id: string, nombre: string) => (await api.put<Clasificacion>(ruta(id), { nombre })).data,
  /** `reemplazo` recibe los cursos de la categoría que se elimina. */
  eliminar: async (id: string, reemplazo?: string) => { await api.delete(ruta(id), { params: reemplazo ? { reemplazo } : undefined }) },
  etiquetasDe: async (cursoId: string) => (await api.get<{ etiquetaIds: string[] }>(`/cursos/${encodeURIComponent(cursoId)}/etiquetas`)).data.etiquetaIds,
  etiquetar: async (cursoId: string, etiquetaIds: string[]) => { await api.put(`/cursos/${encodeURIComponent(cursoId)}/etiquetas`, { etiquetaIds }) },
}
