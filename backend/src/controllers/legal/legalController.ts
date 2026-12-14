import type { FastifyPluginAsync } from "fastify";
import { esquemaConsentimiento, revisionLegal } from "../../dto/legal/legalDto.js";
import type { LegalService } from "../../services/legal/legalService.js";
import { validarEntrada } from "../../shared/validacion.js";

export function legalController(servicio: LegalService): FastifyPluginAsync {
  return async app => {
    app.addHook("onRequest", async (request, reply) => { reply.header("Cache-Control", "private, no-store"); });
    app.get("/api/legal/vigente", () => servicio.vigente());
    app.get<{ Params: { revision: string } }>("/api/legal/versiones/:revision", request =>
      servicio.version(validarEntrada(revisionLegal, request.params.revision)));
    app.post("/api/auth/consentimientos", { bodyLimit: 1024 }, request =>
      servicio.aceptar(request.usuario!, validarEntrada(esquemaConsentimiento, request.body)));
  };
}
