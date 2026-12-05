export type RequisitosCurso = { porcentaje: number; notaMinima: number | null; documentos: boolean; previoId: string | null };

export type EvidenciaRequisitos = {
  presentes: number; sesiones: number; videos: number; videosPendientes: string[];
  documentos: number; documentosPendientes: string[]; nota: number | null; medido: boolean;
};

export function evaluarRequisitos(politica: RequisitosCurso, modalidad: string, evidencia: EvidenciaRequisitos) {
  const pendientes: { tipo: 'ASISTENCIA' | 'VIDEO' | 'EXAMEN' | 'DOCUMENTOS'; mensaje: string; materiales?: string[] }[] = [];
  if (modalidad === 'GRABADO') {
    if (!evidencia.medido || evidencia.videos === 0 || evidencia.videosPendientes.length) {
      pendientes.push({ tipo: 'VIDEO', mensaje: !evidencia.medido || !evidencia.videos ? 'El curso aún debe preparar sus videos medidos.' :
        `Alcanza el ${politica.porcentaje} % de reproducción en cada video obligatorio.`, materiales: evidencia.videosPendientes });
    }
  } else if (!evidencia.sesiones || evidencia.presentes * 100 < evidencia.sesiones * politica.porcentaje) {
    pendientes.push({ tipo: 'ASISTENCIA', mensaje: `Necesitas ${politica.porcentaje} % de asistencia. Tienes ${evidencia.presentes} de ${evidencia.sesiones} sesiones.` });
  }
  if (politica.notaMinima !== null && (evidencia.nota === null || evidencia.nota < politica.notaMinima)) {
    pendientes.push({ tipo: 'EXAMEN', mensaje: `Obtén al menos ${politica.notaMinima} sobre 20 en el examen oficial.` });
  }
  if (politica.documentos && (!evidencia.documentos || evidencia.documentosPendientes.length)) {
    pendientes.push({ tipo: 'DOCUMENTOS', mensaje: evidencia.documentos ? 'Marca como vistos los documentos obligatorios.' :
      'El instructor aún debe preparar los documentos obligatorios.', materiales: evidencia.documentosPendientes });
  }
  return { cumple: pendientes.length === 0, nota: politica.notaMinima === null ? null : evidencia.nota, pendientes };
}
