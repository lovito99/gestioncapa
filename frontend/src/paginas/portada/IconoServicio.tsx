import type { ReactNode } from 'react'

const vino = '#611529'
const dorado = '#D2A94B'
const celeste = '#8CC7E8'
const rosa = '#F6DDE3'

const caja = (x: number, y: number, ancho: number, alto: number, fill = 'white', rx = 2.8) =>
  <rect x={x} y={y} width={ancho} height={alto} rx={rx} fill={fill} />

/** Iconos de «Mis servicios», exportados del Figma (portada pública). */
const ICONOS = {
  catalogo: <>{caja(9.4, 13.1, 13.1, 37.5, dorado)}{caja(24.4, 9.4, 13.1, 41.2, vino)}{caja(39.4, 16.9, 11.2, 33.7, celeste)}</>,
  grabados: <>{caja(7.5, 11.25, 45, 30, celeste)}<path d="M25.3 18.75 38.4 26.25 25.3 33.75Z" fill="white" /><path d="M3.75 48.75h52.5" /></>,
  sala: <>{caja(5.6, 15, 35.6, 28.1, vino)}<path d="M41.25 24.4 54.4 16.9v24.35l-13.15-7.5Z" fill={dorado} /><circle cx="18.75" cy="29.1" r="5.6" fill={rosa} /></>,
  cursos: <><path d="M7.5 13.1C16.25 9.4 23.75 10 30 15c6.25-5 13.75-5.6 22.5-1.9v33.8c-8.75-3.75-16.25-3.1-22.5 1.85-6.25-4.95-13.75-5.6-22.5-1.85Z" fill={rosa} /><path d="M30 15v33.75" /></>,
  qr: <>{caja(9.4, 9.4, 16.85, 16.85)}{caja(33.75, 9.4, 16.85, 16.85)}{caja(9.4, 33.75, 16.85, 16.85)}{caja(14.1, 14.1, 7.5, 7.5, vino)}{caja(38.4, 14.1, 7.5, 7.5, vino)}{caja(14.1, 38.4, 7.5, 7.5, vino)}{caja(33.75, 33.75, 7.5, 7.5, dorado)}{caja(43.1, 43.1, 7.5, 7.5, dorado)}</>,
  pagos: <>{caja(5.6, 15, 48.8, 31.9, dorado)}<path d="M5.6 22.5h48.8V30H5.6Z" fill="#2B2B38" />{caja(13.1, 35.6, 15, 5.65, 'white')}</>,
  constancias: <>{caja(9.4, 7.5, 41.2, 33.75)}<path d="M16.9 16.9h26.2M16.9 24.4h26.2M16.9 31.9H30" /><circle cx="41.25" cy="39.4" r="9.4" fill={dorado} /><path d="m35.6 46.9-1.85 9.35 7.5-4.7 7.5 4.7-1.85-9.35" fill={vino} /></>,
  verificar: <><path d="m30 5.6 20.6 7.5v15C50.6 39.4 43.75 48.1 30 54.4 16.25 48.1 9.4 39.4 9.4 28.1v-15Z" fill={celeste} /><path d="m20.6 29.1 6.6 7.5 13.1-14.1" /></>,
  horas: <><circle cx="30" cy="30" r="23.4" fill={rosa} /><circle cx="30" cy="30" r="16.9" fill="white" /><path d="M30 18.75V30l8.4 5.6" /></>,
  terminos: <>{caja(13.1, 5.6, 33.8, 48.8)}<path d="M20.6 16.9h18.8M20.6 26.25h18.8M20.6 35.6h11.3M31.9 46.9l16.85-13.15" /></>,
  web: <><circle cx="30" cy="30" r="23.4" fill={celeste} /><path d="M6.6 30h46.8M30 6.6c-8.75 15.6-8.75 31.2 0 46.8 8.75-15.6 8.75-31.2 0-46.8Z" /></>,
  whatsapp: <><path d="M30 6.6C9.4 6.6 3.75 28.1 13.1 40.3L8.4 53.4l15-4.65C42.2 58.1 58.1 41.25 52.5 25.3 48.75 13.1 40.3 6.6 30 6.6Z" fill="#7BCB8A" /><path d="M22.5 21.6c0 10.6 5.6 16.2 16.9 16.8l2.8-4.65-6.6-2.8-2.8 2.8c-3.75-1.9-5.9-4.4-6.55-7.5l2.8-2.8-2.8-4.7Z" fill="white" /></>,
} satisfies Record<string, ReactNode>

export type NombreIcono = keyof typeof ICONOS

export function IconoServicio({ nombre, className }: { nombre: NombreIcono; className?: string }) {
  return (
    <svg viewBox="0 0 60 60" fill="none" stroke="#2B2B38" strokeWidth="2.34" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {ICONOS[nombre]}
    </svg>
  )
}
