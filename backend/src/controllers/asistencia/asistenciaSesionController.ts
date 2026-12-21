import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { correccion, filtroSesiones, formatoPlanilla, idAsistencia, listaManual, modoAsistencia, rutaAsistencia } from "../../dto/asistencia/asistenciaSesionDto.js";
import type { crearAsistenciaSesionService } from "../../services/asistencia/asistenciaSesionService.js";
import type { crearPlanillaAsistenciaService } from "../../services/asistencia/planillaAsistenciaService.js";

type Sesion = { Params: { id: string } };
type Registro = { Params: { id: string; participanteId: string } };
type Adjunto = { Params: Registro["Params"] & { cambioId: string } };
type Descarga = { Params: { id: string; formato: string } };

function descargar(reply: FastifyReply, nombre: string, archivo: { tipo: string; contenido: Buffer }) {
  return reply.type(archivo.tipo).header("X-Content-Type-Options", "nosniff")
    .header("Content-Disposition", `attachment; filename="${nombre}"`).send(archivo.contenido);
}

export function asistenciaSesionController(servicio: ReturnType<typeof crearAsistenciaSesionService>,
  exportar: ReturnType<typeof crearPlanillaAsistenciaService>): FastifyPluginAsync {
  return async app => {
    const registro = rutaAsistencia + "/registros/:participanteId";
    app.addHook("onRequest", async (request, reply) => {
      reply.header("Cache-Control", "private, no-store");
    });
    app.get<Sesion>(rutaAsistencia + "/sesion", req => servicio.obtener(idAsistencia.parse(req.params.id), req.usuario!));
    app.put<Sesion>(rutaAsistencia + "/modo", req =>
      servicio.cambiarModo(idAsistencia.parse(req.params.id), req.usuario!, req.ip, modoAsistencia.parse(req.body)));
    app.patch<Registro>(registro, { bodyLimit: 7 * 1024 * 1024 }, req =>
      servicio.guardar(idAsistencia.parse(req.params.id), req.usuario!, req.ip,
        [{ ...correccion.parse(req.body), participanteId: idAsistencia.parse(req.params.participanteId) }], false));
    app.put<Sesion>(rutaAsistencia + "/manual", { bodyLimit: 28 * 1024 * 1024 }, req =>
      servicio.guardar(idAsistencia.parse(req.params.id), req.usuario!, req.ip, listaManual.parse(req.body).registros, true));
    app.get<Registro>(registro + "/historial", req =>
      servicio.historial(idAsistencia.parse(req.params.id), req.usuario!, idAsistencia.parse(req.params.participanteId)));
    app.get<Adjunto>(registro + "/sustentos/:cambioId", async (req, reply) => {
      const archivo = await servicio.sustento(idAsistencia.parse(req.params.id), req.usuario!,
        idAsistencia.parse(req.params.participanteId), idAsistencia.parse(req.params.cambioId));
      const extension = archivo.tipo === "application/pdf" ? "pdf" : archivo.tipo === "image/png" ? "png" : "jpg";
      return descargar(reply, "sustento." + extension, archivo);
    });
    app.get("/api/admin/reportes/asistencia-sesiones", req => servicio.reporte(filtroSesiones.parse(req.query).filtro));
    app.get<Sesion>("/api/cursos/:id/mi-asistencia/detalle", req => servicio.detalle(idAsistencia.parse(req.params.id), req.usuario!));
    for (const [ruta, curso] of [[rutaAsistencia + "/exportar/:formato", false], ["/api/cursos/:id/asistencia/planilla/:formato", true]] as const) {
      app.get<Descarga>(ruta, async (req, reply) => {
        const formato = formatoPlanilla.parse(req.params.formato);
        const archivo = await exportar(idAsistencia.parse(req.params.id), req.usuario!, curso, formato);
        return descargar(reply, archivo.nombre, archivo);
      });
    }
  };
}
