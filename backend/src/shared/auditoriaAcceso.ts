import type { FastifyRequest } from "fastify";

export function auditarAccesoFallido(request: FastifyRequest, estado: number) {
  request.log.child({}, { level: "info" }).warn({
    evento: "accesoFallido", metodo: request.method, ruta: request.routeOptions.url, estado
  }, "Acceso rechazado");
}
