import { api } from '@/lib/api'

/** HU-25 · Hilo de preguntas de una sesión. */
export type Mensaje = { id: string; texto: string; autor: { id: string; nombre: string; rol: 'ADMIN' | 'INSTRUCTOR' | 'AGREMIADO' }; creadoEn: string }
export type Pregunta = Mensaje & { respuestas: Mensaje[] }

const ruta = (cursoId: string, sesionId: string) => `/cursos/${encodeURIComponent(cursoId)}/sesiones/${encodeURIComponent(sesionId)}/preguntas`

export const foro = {
  listar: async (cursoId: string, sesionId: string) => (await api.get<Pregunta[]>(ruta(cursoId, sesionId))).data,
  preguntar: async (cursoId: string, sesionId: string, texto: string) => (await api.post<Pregunta>(ruta(cursoId, sesionId), { texto })).data,
  responder: async (cursoId: string, sesionId: string, preguntaId: string, texto: string) =>
    (await api.post<Mensaje>(`${ruta(cursoId, sesionId)}/${encodeURIComponent(preguntaId)}/respuestas`, { texto })).data,
  eliminar: async (cursoId: string, sesionId: string, mensajeId: string) => { await api.delete(`${ruta(cursoId, sesionId)}/${encodeURIComponent(mensajeId)}`) },
}
