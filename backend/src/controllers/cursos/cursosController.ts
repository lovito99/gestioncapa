import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { CursosService } from "../../services/cursos/cursosService.js";

type ConId = FastifyRequest<{ Params: { id: string; moduloId?: string; materialId?: string } }>;
type ConPortada = FastifyRequest<{ Params: { id: string; version: string; variante: string } }>;

/** `limiteCuerpoPortada` admite la portada en base64 dentro del JSON. */
export function cursosController(servicio: CursosService, opciones: { limiteCuerpoPortada: number; origenWebCppp?: string }): FastifyPluginAsync {
  return async (app) => {
    app.get("/api/admin/catalogo", async () => servicio.opcionesCatalogo());

    for (const tipo of ["categorias", "etiquetas"] as const) {
      app.post(`/api/admin/catalogo/${tipo}`, async (request, reply) =>
        reply.code(201).send(await servicio.crearOpcion(tipo, request.body)));
    }

    app.delete("/api/admin/catalogo/categorias", async (request, reply) => {
      await servicio.eliminarCategoria(request.query);
      return reply.code(204).send();
    });

    app.put("/api/admin/cursos/:id/clasificacion", async (request: ConId) =>
      servicio.actualizarClasificacion(request.params.id, request.body));

    app.put("/api/cursos/:id/portada", { bodyLimit: opciones.limiteCuerpoPortada }, async (request: ConId) => {
      const resultado = await servicio.guardarPortada(request.params.id, request.body);
      request.log.info({ cursoId: request.params.id, usuarioId: request.usuario!.id }, "Portada guardada");
      return resultado;
    });

    app.delete("/api/cursos/:id/portada", async (request: ConId, reply) => {
      await servicio.retirarPortada(request.params.id);
      request.log.info({ cursoId: request.params.id, usuarioId: request.usuario!.id }, "Portada retirada");
      return reply.code(204).send();
    });

    app.get("/api/cursos/:id/portada", async (request: ConId, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const archivo = await servicio.portadaPrivada(request.params.id, request.usuario!);
      return reply.type("image/jpeg").header("X-Content-Type-Options", "nosniff").send(archivo);
    });

    app.get("/api/publico/cursos/:id/portada/:version/:variante", async (request: ConPortada, reply) => {
      const { id, version, variante } = request.params;
      const { archivo, tipo, etiqueta } = await servicio.portadaPublica(id, version, variante);
      // La URL cambia con cada versión; aun así se revalida para no servir un curso que dejó de estar publicado.
      reply.header("Cache-Control", "public, no-cache").header("ETag", etiqueta)
        .header("X-Content-Type-Options", "nosniff").header("Cross-Origin-Resource-Policy", "cross-origin");
      if (request.headers["if-none-match"] === etiqueta) return reply.code(304).send();
      return reply.type(tipo).send(archivo);
    });

    app.put("/api/cursos/:id/plazo-pago", async (request: ConId) =>
      servicio.definirPlazoPago(request.params.id, request.body));
    app.post("/api/cursos/:id/reabrir-pago", async (request: ConId) =>
      servicio.reabrirPago(request.params.id, request.body));

    app.patch("/api/cursos/:id/cobro", async (request: ConId) => servicio.cambiarCobro(request.params.id, request.usuario!, request.body));

    app.get("/api/publico/cursos", async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      return servicio.catalogoPublico(request.query);
    });

    app.get("/api/publico/cursos/vigentes", { config: { cors: false } }, async (request, reply) => {
      reply.header("Cache-Control", "no-store").header("Vary", "Origin");
      if (opciones.origenWebCppp && request.headers.origin === opciones.origenWebCppp) {
        reply.header("Access-Control-Allow-Origin", opciones.origenWebCppp);
      }
      return servicio.cursosVigentesParaWeb(request.query);
    });

    app.get("/api/publico/cursos/:id", async (request: ConId, reply) => {
      reply.header("Cache-Control", "no-store");
      return servicio.cursoPublico(request.params.id);
    });

    app.get("/api/publico/cursos/:id/compartir", async (request: ConId, reply) => {
      reply.header("Cache-Control", "no-store");
      return servicio.compartir(request.params.id);
    });

    app.get("/api/cursos/:id/inscritos", async (request: ConId, reply) => {
      reply.header("Cache-Control", "private, no-store");
      return servicio.inscritos(request.params.id, request.usuario!);
    });

    app.get("/api/cursos/instructores", async () => servicio.instructores());
    app.get("/api/cursos", async (request) => servicio.listar(request.usuario!));
    app.get("/api/catalogo/cursos", async () => servicio.catalogo());

    app.get("/api/catalogo/cursos/pagina", async (request, reply) => {
      reply.header("Cache-Control", "private, no-store");
      return servicio.paginaCatalogo(request.usuario!, request.query);
    });

    app.get("/api/admin/cursos/:id/verificaciones", async (request: ConId, reply) => {
      reply.header("Cache-Control", "private, no-store");
      return servicio.pendientesVerificacion(request.params.id, request.query);
    });

    app.post<{ Params: { id: string; solicitudId: string } }>("/api/admin/cursos/:id/verificaciones/:solicitudId", async (request, reply) => {
      reply.header("Cache-Control", "private, no-store");
      return servicio.revisarVerificacion(request.params.id, request.params.solicitudId, request.usuario!.id);
    });

    app.put("/api/cursos/:id", async (request: ConId, reply) =>
      reply.header("Cache-Control", "private, no-store").send(await servicio.editarCierre(request.params.id, request.usuario!, request.body)));

    app.get("/api/cursos/:id/inscripcion-tardia", async (request: ConId, reply) => {
      reply.header("Cache-Control", "private, no-store");
      return servicio.buscarParaInscripcion(request.params.id, request.usuario!, request.query);
    });

    app.post("/api/cursos/:id/inscripcion-tardia", async (request: ConId, reply) =>
      reply.code(201).send(await servicio.inscribirTarde(request.params.id, request.usuario!, request.body)));

    app.post("/api/cursos/:id/inscripcion-tardia/justificaciones", async (request: ConId, reply) =>
      reply.code(201).send(await servicio.justificarFalta(request.params.id, request.usuario!, request.ip, request.body)));

    app.post("/api/cursos/:id/inscribirme", async (request: ConId, reply) => {
      const resultado = await servicio.inscribirme(request.params.id, request.usuario!, request.body);
      reply.header("Cache-Control", "private, no-store");
      if ("impedimento" in resultado) {
        const { estado, codigo, mensaje } = resultado.impedimento;
        return reply.code(estado).send({ code: codigo, message: mensaje });
      }
      if (resultado.cuerpo.estado === "PENDIENTE_VERIFICACION") return reply.code(202).send(resultado.cuerpo);
      return reply.code(resultado.nueva ? 201 : 200).send(resultado.cuerpo);
    });

    app.post("/api/cursos", { bodyLimit: opciones.limiteCuerpoPortada }, async (request, reply) => {
      const { id, conPortada, curso } = await servicio.crear(request.body, request.usuario!.id);
      if (conPortada) request.log.info({ cursoId: id, usuarioId: request.usuario!.id }, "Curso creado con portada");
      return reply.code(201).send(curso);
    });

    app.get("/api/cursos/:id", async (request: ConId, reply) =>
      reply.header("Cache-Control", "private, no-store").send(await servicio.detalle(request.params.id, request.usuario!)));

    app.get("/api/cursos/:id/mi-asistencia", async (request: ConId, reply) =>
      reply.header("Cache-Control", "private, no-store").send(await servicio.miAsistencia(request.params.id, request.usuario!)));

    app.post("/api/cursos/:id/sesiones", async (request: ConId, reply) =>
      reply.code(201).send(await servicio.programarSesion(request.params.id, request.usuario!, request.body)));

    app.post("/api/cursos/:id/publicar", async (request: ConId) => servicio.publicar(request.params.id, request.usuario!));

    app.post("/api/cursos/:id/modulos/:moduloId/materiales", { bodyLimit: 8 * 1024 * 1024 }, async (request: ConId, reply) =>
      reply.code(201).send(await servicio.agregarMaterial(request.params.id, request.params.moduloId, request.usuario!, request.body)));

    app.get("/api/cursos/:id/modulos/:moduloId/materiales/:materialId/archivo", async (request: ConId, reply) => {
      const archivo = await servicio.archivoMaterial(request.params.id, request.params.moduloId, request.params.materialId, request.usuario!);
      return reply.header("Cache-Control", "private, no-store").header("Content-Disposition", 'attachment; filename="material.pdf"').type("application/pdf").send(archivo);
    });
  };
}
