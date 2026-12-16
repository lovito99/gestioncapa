import { api } from '@/lib/api'

/** HU-38 · Curso que hay que terminar antes. `cumplido` es de quien consulta. */
export const cursoPrevio = {
  definir: async (cursoId: string, cursoPrevioId: string | null) => { await api.put(`/cursos/${encodeURIComponent(cursoId)}/curso-previo`, { cursoPrevioId }) },
}
