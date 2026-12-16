import { api } from '@/lib/api'
import { guardarDescargaPdf, leerPdfBase64 } from './cursos'
import type { PoliticaTrabajo } from './requisitosCurso'

export type Entrega = {
  usuarioId: string
  nombre: string
  entregadoEn: string
  calificadoEn: string | null
  estado: 'ENTREGADO' | 'CALIFICADO'
  nota: number | null
  comentario: string | null
}
type Trabajos = { trabajo: (PoliticaTrabajo & { vencido: boolean }) | null; entregas: Entrega[] }
const ruta = (id: string) => `/cursos/${id}/trabajos`

export const trabajos = {
  consultar: async (id: string) => (await api.get<Trabajos>(ruta(id))).data,
  async entregar(id: string, archivo: File) {
    if (!archivo.size || !/\.pdf$/i.test(archivo.name) || (archivo.type && archivo.type !== 'application/pdf')) {
      throw new Error('Selecciona un archivo PDF válido.')
    }
    const contenidoBase64 = await leerPdfBase64(archivo)
    await api.post(ruta(id), { contenidoBase64 })
  },
  async descargar(id: string, usuarioId: string) {
    const respuesta = await api.get<Blob>(`${ruta(id)}/${usuarioId}/pdf`, { responseType: 'blob' })
    guardarDescargaPdf(respuesta.data, 'trabajo.pdf')
  },
  calificar: (id: string, usuarioId: string, nota: number, comentario: string) =>
    api.put(`${ruta(id)}/${usuarioId}/calificacion`, { nota, comentario }),
}
