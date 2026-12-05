import type { FastifyPluginAsync } from "fastify";
import { filtrosReporte, paginaReporte, parametroCursoReporte, parametroFormatoReporte } from "../../dto/reportes/reporteDto.js";
import type { ReportesService } from "../../services/reportes/reportesService.js";

export const rutaReportes = "/api/admin/reportes";

export function reportesController(servicio: ReportesService): FastifyPluginAsync {
  return async app => {
    app.addHook("onRequest", async (request, reply) => { reply.header("Cache-Control", "private, no-store"); });

    app.get(`${rutaReportes}/cursos/:id`, request => {
      const { id } = parametroCursoReporte.parse(request.params);
      const { pagina, limite, ...periodo } = paginaReporte.parse(request.query);
      return servicio.curso(id, periodo, pagina, limite);
    });

    app.get(`${rutaReportes}/indicadores`, request => servicio.indicadores(filtrosReporte.parse(request.query)));

    app.get(`${rutaReportes}/exportar/:formato`, async (request, reply) => {
      const { formato } = parametroFormatoReporte.parse(request.params);
      const filtros = filtrosReporte.parse(request.query);
      const archivo = await servicio.exportar(filtros, formato);
      const nombre = filtros.cursoId ? `reporte-curso-${filtros.cursoId}` : "reporte-indicadores";
      return reply.header("Content-Disposition", `attachment; filename="${nombre}.${formato}"`)
        .type(formato === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        .send(archivo);
    });
  };
}
