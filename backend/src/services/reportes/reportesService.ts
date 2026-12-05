import type { FiltrosReporte, PeriodoReporte } from "../../entities/reportes/reporte.js";
import type * as Repositorio from "../../repositories/reportes/reportesRepository.js";
import type * as Archivos from "../../providers/reportes/archivosReporte.js";
import { ErrorAplicacion } from "../../shared/errorAplicacion.js";

const limiteExportacion = 10000;
const cursoNoExiste = () => new ErrorAplicacion(404, "CURSO_NO_EXISTE", "El curso no existe.");

export function crearReportesService(repositorio: typeof Repositorio, archivos: typeof Archivos) {
  return {
    async curso(id: string, periodo: PeriodoReporte, pagina: number, limite: number) {
      const reporte = await repositorio.leerReporteCurso(id, periodo, limite, (pagina - 1) * limite);
      if (!reporte) throw cursoNoExiste();
      return { ...reporte, pagina, limite };
    },
    async indicadores(filtros: FiltrosReporte) {
      const resultado = await repositorio.leerIndicadores(filtros);
      if (!resultado) throw cursoNoExiste();
      return resultado;
    },
    async exportar(filtros: FiltrosReporte, formato: "pdf" | "xlsx") {
      const { reporte, indicadores } = await repositorio.prepararExportacion(filtros, limiteExportacion);
      if (!indicadores || (filtros.cursoId && !reporte)) throw cursoNoExiste();
      if (reporte && reporte.totales.filas > limiteExportacion) {
        throw new ErrorAplicacion(422, "REPORTE_DEMASIADO_GRANDE", "El reporte supera 10 000 filas. Acota las fechas para descargarlo.");
      }
      return formato === "pdf" ? archivos.pdfReporte({ filtros, reporte, indicadores }) : archivos.excelReporte({ filtros, reporte, indicadores });
    }
  };
}

export type ReportesService = ReturnType<typeof crearReportesService>;
