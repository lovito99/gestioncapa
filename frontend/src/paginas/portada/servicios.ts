import { CPPP } from '@/lib/cppp'
import type { NombreIcono } from './IconoServicio'

export type Servicio = { texto: string; icono: NombreIcono; to?: string; url?: string }

export const AYUDA_WHATSAPP = `https://wa.me/51${CPPP.whatsapp}`

const CATALOGO: Servicio = { texto: 'Catálogo de cursos', icono: 'catalogo', to: '/capacitaciones' }
const CONSTANCIAS: Servicio = { texto: 'Mis constancias', icono: 'constancias', to: '/participante/certificados' }
const VERIFICAR: Servicio = { texto: 'Verificar certificado', icono: 'verificar', to: '/verificar' }
const WHATSAPP: Servicio = { texto: 'Ayuda por WhatsApp', icono: 'whatsapp', url: AYUDA_WHATSAPP }

/** «¿Qué quieres hacer hoy?» */
export const ACCESOS: Servicio[] = [CATALOGO, CONSTANCIAS, VERIFICAR, WHATSAPP]

/** Panel «Mis servicios». Las rutas privadas piden iniciar sesión y regresan a su destino. */
export const SERVICIOS: Servicio[] = [
  CATALOGO,
  { texto: 'Cursos grabados', icono: 'grabados', to: '/capacitaciones?modalidad=GRABADO' },
  // Cada sala virtual se abre desde la ficha de un curso inscrito
  { texto: 'Sala virtual', icono: 'sala', to: '/participante/cursos' },
  { texto: 'Mis cursos', icono: 'cursos', to: '/participante/cursos' },
  { texto: 'Mi QR', icono: 'qr', to: '/participante/mi-qr' },
  { texto: 'Pagos', icono: 'pagos', to: '/participante/cursos' },
  CONSTANCIAS,
  VERIFICAR,
  { texto: 'Mis horas', icono: 'horas', to: '/historial' },
  { texto: 'Términos', icono: 'terminos', to: '/terminos' },
  { texto: 'Web del CPPP', icono: 'web', url: CPPP.web.url },
  WHATSAPP,
]

/**
 * Fotos del carrusel (1440 × 520 px). Va vacío hasta que el CPPP entregue las fotos y el permiso
 * de las personas que aparecen en ellas; mientras tanto se ve el fondo institucional.
 */
export const FOTOS_PORTADA: { src: string; descripcion: string }[] = []
