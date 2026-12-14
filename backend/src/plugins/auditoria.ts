import type { FastifyInstance } from "fastify";
import { rutaCallbackGoogle, rutaGoogle } from "../dto/auth/authGoogleDto.js";
import { auditarAccesoFallido } from "../shared/auditoriaAcceso.js";
import { buscarPermiso } from "./permisos.js";

export function registrarAuditoria(app: FastifyInstance) {
  app.addHook("onResponse", async (request, reply) => {
    const ruta = request.routeOptions.url;
    if (!ruta) return;
    const { method: metodo, usuario } = request;
    const estado = reply.statusCode;
    const permiso = buscarPermiso(metodo, ruta);
    const intentoIngreso = ruta === "/api/auth/login" || (ruta.startsWith(`${rutaGoogle}/`) && ruta !== rutaCallbackGoogle);
    const accesoRechazado = permiso && permiso.acceso !== "publico" && (estado === 401 || estado === 403);
    if ((intentoIngreso && estado >= 400) || accesoRechazado) auditarAccesoFallido(request, estado);

    if (usuario?.role === "admin") {
      request.log.child({}, { level: "info" }).info({
        evento: "accionAdministrativa", metodo, ruta, estado, actorId: usuario.id
      }, "Acción administrativa");
    }
  });
}
