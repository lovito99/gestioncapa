import type { CertificadoHistorial, ResumenAsistencia, ResumenHoras, SesionHistorial } from "../../entities/historial/historial.js";

export function ocultarDni(dni: string | null) { return dni && /^\d{8}$/.test(dni) ? `****${dni.slice(-4)}` : null; }
export function resumirAsistencia(sesiones: SesionHistorial[]): ResumenAsistencia {
  const realizadas = sesiones.filter(s => s.contabiliza);
  const presentes = realizadas.filter(s => s.estado === 'PRESENTE').length;
  return { presentes, realizadas: realizadas.length, porcentaje: realizadas.length ? Math.round(presentes * 10000 / realizadas.length) / 100 : null };
}

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const horas = (cantidad: number) => Math.round(cantidad * 100 / 60) / 100;

type Credito = Pick<CertificadoHistorial, 'estado' | 'horasLectivas' | 'emitidoEn'> & { cursoId?: string };

/** Cada justificación descuenta su duración, incluso si supera el tope de exclusiones. */
function minutosJustificados(sesiones: SesionHistorial[]) {
  const porCurso = new Map<string, number>();
  for (const s of sesiones) {
    if (s.estado !== 'JUSTIFICADA' || !s.cursoId) continue;
    const duracion = minutos(s.horaFin) - minutos(s.horaInicio);
    porCurso.set(s.cursoId, (porCurso.get(s.cursoId) ?? 0) + duracion);
  }
  return porCurso;
}

/** Se acumulan minutos por año de emisión en Perú y se redondea solo al presentar horas. */
export function resumirHoras(certificados: Credito[], sesiones: SesionHistorial[] = []): ResumenHoras {
  const descuentos = minutosJustificados(sesiones);
  const porAnio = new Map<string, number>();
  const formato = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric' });
  let total = 0;
  for (const certificado of certificados) {
    if (certificado.estado !== 'VALIDO') continue;
    const anio = formato.format(new Date(certificado.emitidoEn));
    const descuento = certificado.cursoId ? descuentos.get(certificado.cursoId) ?? 0 : 0;
    const acreditados = Math.max(0, certificado.horasLectivas * 60 - descuento);
    total += acreditados;
    porAnio.set(anio, (porAnio.get(anio) ?? 0) + acreditados);
  }
  return {
    total: horas(total),
    porAnio: [...porAnio].sort(([a], [b]) => b.localeCompare(a)).map(([anio, cantidad]) => ({ anio, horas: horas(cantidad) }))
  };
}
