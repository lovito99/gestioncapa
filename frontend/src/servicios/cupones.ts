import { api } from '@/lib/api'

/** HU-48 · Cupones de descuento y paquetes de cursos. */
export type TipoDescuento = 'PORCENTAJE' | 'MONTO'
export type Cupon = { id: string; codigo: string; tipo: TipoDescuento; valor: number; usosTotales: number; usosDisponibles: number; venceEl: string }
export type CuponEntrada = Pick<Cupon, 'codigo' | 'tipo' | 'valor' | 'venceEl'> & { usos: number }
export type Paquete = { id: string; nombre: string; precio: number; activo: boolean; cursos: { id: string; titulo: string; costo: number }[] }
export type PaqueteEntrada = { nombre: string; precio: number; cursoIds: string[]; activo?: boolean }
export type CuponAplicado = { codigo: string; precioCentimos: number; descuentoCentimos: number; totalCentimos: number }

const uno = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`

export const cupones = {
  listar: async () => (await api.get<Cupon[]>('/cupones')).data,
  guardar: async (id: string | null, entrada: CuponEntrada) =>
    (id ? await api.put<Cupon>(uno('/cupones', id), entrada) : await api.post<Cupon>('/cupones', entrada)).data,
  aplicar: async (pagoId: string, codigo: string) => (await api.post<CuponAplicado>(`${uno('/pagos', pagoId)}/cupon`, { codigo })).data,
  paquetes: async () => (await api.get<Paquete[]>('/paquetes')).data,
  guardarPaquete: async (id: string | null, entrada: PaqueteEntrada) =>
    (id ? await api.put<Paquete>(uno('/paquetes', id), entrada) : await api.post<Paquete>('/paquetes', entrada)).data,
  comprarPaquete: async (id: string) => (await api.post<{ inscritos: number }>(`${uno('/paquetes', id)}/comprar`, {})).data,
}
