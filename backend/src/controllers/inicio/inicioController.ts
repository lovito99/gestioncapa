import type { FastifyPluginAsync } from "fastify";
import type { PanelInicio } from "../../entities/inicio/panelInicio.js";

export function inicioController(leer: (rol: PanelInicio["rol"], usuarioId: number) => Promise<PanelInicio>): FastifyPluginAsync {
  return async app => {
    app.get("/api/inicio", async (request, reply) => {
      const usuario = request.usuario!;
      reply.header("Cache-Control", "private, no-store");
      return leer(usuario.role.toUpperCase() as PanelInicio["rol"], usuario.id);
    });
  };
}
