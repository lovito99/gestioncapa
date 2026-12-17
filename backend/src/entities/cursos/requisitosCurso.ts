export type TrabajoFinal = { plazo: string; notaMinima: number };
export type RequisitosCurso = { justificacionesMaximas?: number | undefined; trabajo?: TrabajoFinal | null | undefined; porcentaje: number; notaMinima: number | null; documentos: boolean; previoId: string | null };

export type EvidenciaRequisitos = {
  presentes: number; sesiones: number; videos: number; videosPendientes: string[];
  documentos: number; documentosPendientes: string[]; nota: number | null; medido: boolean; trabajoEntregado: boolean; notaTrabajo: number | null;
};

type Pendiente = {
  tipo: 'ASISTENCIA' | 'VIDEO' | 'EXAMEN' | 'DOCUMENTOS' | 'TRABAJO';
  mensaje: string;
  materiales?: string[];
  estadoTrabajo?: 'PENDIENTE' | 'ENTREGADO' | 'CALIFICADO';
};

export function evaluarRequisitos(politica: RequisitosCurso, modalidad: string, evidencia: EvidenciaRequisitos) {
  const pendientes: Pendiente[] = [];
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
  if (politica.trabajo) {
    if (!evidencia.trabajoEntregado) {
      pendientes.push({ tipo: 'TRABAJO', estadoTrabajo: 'PENDIENTE', mensaje: 'Entrega el trabajo final en PDF.' });
    } else if (evidencia.notaTrabajo === null) {
      pendientes.push({ tipo: 'TRABAJO', estadoTrabajo: 'ENTREGADO', mensaje: 'El instructor aún debe calificar el trabajo final.' });
    } else if (evidencia.notaTrabajo < politica.trabajo.notaMinima) {
      pendientes.push({ tipo: 'TRABAJO', estadoTrabajo: 'CALIFICADO',
        mensaje: `El trabajo final requiere al menos ${politica.trabajo.notaMinima} sobre 20.` });
    }
  }
  return { cumple: pendientes.length === 0, nota: politica.notaMinima === null ? null : evidencia.nota, pendientes };
}
