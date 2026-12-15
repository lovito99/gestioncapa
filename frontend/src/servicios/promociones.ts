import { api } from '@/lib/api'

type Cupon = { codigo: string; descuentoCentimos: number; vence: string; disponibles: number }
type Paquete = { id: string; nombre: string; precioCentimos: number; cursos: string[] }

export const promociones = {
  cupones: async () => (await api.get<Cupon[]>('/admin/cupones')).data,
  crearCupon: async (datos: Omit<Cupon, 'disponibles'> & { usos: number }) =>
    (await api.post('/admin/cupones', datos)).data,
  aplicar: async (id: string, codigo: string) => (await api.post('/pagos/' + id + '/cupon', { codigo })).data,
  paquetes: async () => (await api.get<Paquete[]>('/paquetes')).data,
  crearPaquete: async (datos: Omit<Paquete, 'id'>) => (await api.post('/admin/paquetes', datos)).data,
  comprar: async (id: string) => (await api.post<{ cursoId: string; pagoId: string }>('/paquetes/' + id + '/comprar', {})).data,
}
