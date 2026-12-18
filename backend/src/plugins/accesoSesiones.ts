import { rutaAsistencia } from "../dto/asistencia/asistenciaSesionDto.js";
import type { FastifyInstance } from "fastify";
import { rutaPuerta } from "../dto/asistencia/asistenciaPuertaDto.js";
import { idInstructorClase, leerIdClase } from "../dto/clases/claseDto.js";
import { cursoDeSesion } from "../repositories/cursos/accesoCursoRepository.js";

const rutasConControlDeAsistencia = new Set([
  "/sesion", "/modo", "/manual", "/exportar/:formato", "/registros/:participanteId",
  "/registros/:participanteId/historial", "/registros/:participanteId/sustentos/:cambioId"
].map(sufijo => rutaAsistencia + sufijo));

/** Protege las sesiones de un curso también cuando se accede a ellas por las rutas de clases. */
export function registrarAccesoSesiones(app: FastifyInstance) {
  app.addHook("onRoute", (opciones) => {
    if (!opciones.url.startsWith("/api/clases/:id")) return;
    // HU-62 comprueba la asignación de la clase y la emisión bajo bloqueo, incluso después del cierre.
    if (rutasConControlDeAsistencia.has(opciones.url)) return;
    // Estas rutas aplican su propio permiso por sesión con el encargado efectivo.
    if ([rutaPuerta, `${rutaPuerta}/buscar-dni`, `${rutaPuerta}/:marcaId`].includes(opciones.url)) return;
    opciones.preHandler = [...[opciones.preHandler ?? []].flat(), async (request, reply) => {
      const { id } = request.params as { id: string };
      if (leerIdClase(id) === null) return;
      const curso = await cursoDeSesion(id, request.usuario!.id);
      if (!curso) return; // Las clases anteriores conservan su contrato.
      if (request.usuario!.role === "instructor" && curso.instructorId !== String(request.usuario!.id)) {
        return reply.code(403).send({ code: "SIN_PERMISO", message: "No tienes permiso para acceder a esta sesión." });
      }
      if (curso.estado === "CERRADO" && (["PUT", "POST", "DELETE", "PATCH"].includes(request.method) || opciones.url.endsWith("/qr"))) {
        return reply.code(409).send({ code: "CURSO_CERRADO", message: "El curso está cerrado y sus sesiones no se modifican." });
      }
      if (request.method === "PUT") {
        const cuerpo = request.body as { instructorId?: unknown } | null;
        const instructor = idInstructorClase.safeParse(cuerpo?.instructorId);
        if (!instructor.success || String(instructor.data) !== curso.instructorId) {
          return reply.code(422).send({ code: "VALIDACION", message: "La sesión debe conservar el instructor del curso.", fields: { instructorId: "Selecciona el instructor asignado al curso." } });
        }
      }
    }];
  });
}
