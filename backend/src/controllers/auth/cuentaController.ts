import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { confirmarCorreo, confirmarRecuperacion, editarTelefono, solicitarCorreo, solicitudRecuperacion } from "../../dto/auth/cuentaDto.js";
import { editarAcademico } from "../../dto/auth/academicoDto.js";
import type { CuentaService } from "../../services/auth/cuentaService.js";

function actorDe(request: FastifyRequest) {
  return { id: request.usuario!.id, version: request.versionSesion! };
}

export function cuentaController(servicio: CuentaService): FastifyPluginAsync {
  return async app => {
    app.addHook("onRequest", async (request, reply) => { reply.header("Cache-Control", "private, no-store"); });
    app.post("/api/auth/recuperar", { bodyLimit: 4096 }, async (request, reply) => {
      const { email } = solicitudRecuperacion.parse(request.body);
      await servicio.recuperar(email, request.ip, () => request.log.warn("No se pudo enviar el enlace de recuperación"));
      return reply.code(202).send();
    });
    app.post("/api/auth/recuperar/confirmar", { bodyLimit: 4096 }, async request => {
      const { token, password } = confirmarRecuperacion.parse(request.body);
      return servicio.confirmarRecuperacion(token, password, request.ip, () => request.log.warn("No se pudo completar una acción posterior a la recuperación"));
    });
    app.get("/api/perfil", async request => servicio.perfil(actorDe(request)));
    app.patch("/api/perfil/academico", { bodyLimit: 4096 }, async request => {
      return servicio.editarAcademico(actorDe(request), editarAcademico.parse(request.body));
    });
    app.patch("/api/perfil", { bodyLimit: 4096 }, async request => {
      return servicio.editarCelular(actorDe(request), editarTelefono.parse(request.body).celular);
    });
    app.post("/api/perfil/correo", { bodyLimit: 4096 }, async (request, reply) => {
      const { email, password } = solicitarCorreo.parse(request.body);
      await servicio.solicitarCorreo(actorDe(request), email, password);
      return reply.code(202).send();
    });
    app.post("/api/perfil/correo/confirmar", { bodyLimit: 4096 }, async request => {
      return servicio.confirmarCorreo(confirmarCorreo.parse(request.body).token, request.ip);
    });
  };
}
