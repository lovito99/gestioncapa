import escribirExcel, { type SheetData } from "write-excel-file/node";
import type { FiltrosReporte, IndicadoresReporte, ReporteCurso } from "../../entities/reportes/reporte.js";
import { crearPdfTexto } from "../../shared/pdf.js";

const estados: Record<string, string> = {
  EN_CURSO: "En curso", TERMINADO: "Terminado", CANCELADA: "Cancelada",
  PENDIENTE_PAGO: "Pendiente de pago", SIN_INSCRIPCION: "Sin inscripción al curso"
};

type DatosExportacion = {
  filtros: FiltrosReporte;
  reporte: ReporteCurso | null;
  indicadores: IndicadoresReporte;
};

function resumen({ filtros, reporte, indicadores }: DatosExportacion): [string, string | number][] {
  const cifras: [string, string | number][] = [
    ["Curso", reporte?.curso.titulo ?? "Todos los cursos y sesiones independientes"],
    ["Desde (Lima)", filtros.desde ?? "Sin límite"],
    ["Hasta (Lima)", filtros.hasta ?? "Sin límite"],
    ["Horas de capacitación dictadas", indicadores.horasDictadas],
    ["Certificados válidos emitidos", indicadores.certificados],
    ["Asistencias registradas", indicadores.presentes],
    ["Asistencias posibles", indicadores.oportunidades],
    ["Porcentaje de asistencia", indicadores.porcentajeAsistencia === null ? "Sin sesiones con inscritos" : indicadores.porcentajeAsistencia + "%"]
  ];
  if (!reporte) return cifras;
  const total = reporte.totales;
  return [...cifras,
    ["Inscripciones registradas en el periodo", total.inscripciones],
    ["Participantes con registros", total.filas],
    ["Participantes aprobados", total.aprobados],
    ["Pagos confirmados", total.pagos],
    ["Pagos pendientes vigentes", total.pendientes],
    ["Importe confirmado (PEN)", total.importePagadoCentimos / 100]
  ];
}

export function pdfReporte(datos: DatosExportacion) {
  const participantes = datos.reporte?.items ?? [];
  return crearPdfTexto("CPPP | Reporte de capacitación", [
    ...resumen(datos).map(([nombre, valor]) => `${nombre}: ${valor}`),
    ...(datos.reporte ? ["", "PARTICIPANTES",
      ...(participantes.length ? participantes.map(fila => [
        `${fila.nombre} | DNI: ${fila.dniEnmascarado ?? "No registrado"}`,
        `   Inscripción: ${fila.inscritoEn ?? "–"} | ${estados[fila.estado] ?? fila.estado}`,
        `   Asistencia: ${fila.presentes}/${fila.sesiones} | Evaluación: ${fila.nota ?? "Sin nota"}${fila.aprobado === null ? "" : fila.aprobado ? " (Aprobado)" : " (No aprobado)"}`,
        `   Pagos: ${fila.pagos} confirmados (PEN ${(fila.importePagadoCentimos / 100).toFixed(2)}), ${fila.pendientes} pendientes | Certificados: ${fila.certificados}`,
        ""
      ]) : ["No hay registros para los filtros aplicados."])
    ] : [])
  ]);
}

export function excelReporte(datos: DatosExportacion) {
  const cabecera = (value: string) => ({ value, fontWeight: "bold" as const, textColor: "#FFFFFF", backgroundColor: "#183A4A" });
  const filas: SheetData = [[cabecera("CPPP | Reporte de capacitación")], ...resumen(datos)];
  if (datos.reporte) {
    filas.push([], ["Participante", "DNI", "Inscripción (Lima)", "Estado", "Presentes", "Sesiones", "Nota",
      "Aprobado", "Pagos", "Pendientes", "Importe (PEN)", "Certificados"].map(cabecera));
    for (const fila of datos.reporte.items) {
      filas.push([
        fila.nombre, fila.dniEnmascarado ?? "", fila.inscritoEn ?? "", estados[fila.estado] ?? fila.estado,
        fila.presentes, fila.sesiones, fila.nota, fila.aprobado === null ? "" : fila.aprobado ? "Sí" : "No",
        fila.pagos, fila.pendientes, { value: fila.importePagadoCentimos / 100, format: "#,##0.00" }, fila.certificados
      ]);
    }
  }
  return escribirExcel(filas, {
    sheet: "Reporte",
    columns: [42, 36, 20, 25, 12, 10, 10, 12, 10, 12, 17, 14].map(width => ({ width }))
  }).toBuffer();
}
