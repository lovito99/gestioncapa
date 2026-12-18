import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { datosReunion, editarReunion, identificadorReunion, idParticipante, modoEspera, solicitudInvitado, politicasReunion, solicitudCredencial } from "../../dto/reuniones/reunionDto.js";
import type { DestinoReunion, ReunionesService } from "../../services/reuniones/reunionesService.js";

type SolicitudReunion = FastifyRequest<{ Params: { identificador: string; usuarioIdentificador?: string } }>;
const rutaBase = "/api/reuniones";
const acciones: Record<string, DestinoReunion> = { iniciar: "iniciada", cancelar: "cancelada", finalizar: "finalizada" };
const reunionDe = (solicitud: SolicitudReunion) => identificadorReunion.parse(solicitud.params.identificador);

export function reunionesController(servicio: ReunionesService, limitar: (ip: string) => Promise<number>): FastifyPluginAsync {
  return async (app) => {
    const invitacion = "/api/publico/invitaciones/:codigo";
    const publico = {
      bodyLimit: 2048,
      preHandler: async (solicitud: FastifyRequest, respuesta: FastifyReply) => {
        respuesta.header("Cache-Control", "no-store");
        const espera = await limitar(solicitud.ip);
        if (espera) return respuesta.header("Retry-After", String(espera)).code(429).send({
          code: "LIMITE_PETICIONES", message: "Demasiados intentos. Vuelve a intentarlo en un momento."
        });
      }
    };
    app.get<{ Params: { codigo: string } }>(invitacion, publico, solicitud => servicio.consultarInvitacion(solicitud.params.codigo));
    app.post<{ Params: { codigo: string } }>(`${invitacion}/credencial`, publico, async solicitud => {
      const { nombre, aceptaGrabacion } = solicitudInvitado.parse(solicitud.body);
      return servicio.credencialInvitado(solicitud.params.codigo, nombre, aceptaGrabacion);
    });

    app.post(`${rutaBase}/:identificador/invitaciones`, async (solicitud: SolicitudReunion, respuesta) => {
      respuesta.header("Cache-Control", "no-store");
      return respuesta.code(201).send(await servicio.invitar(reunionDe(solicitud), solicitud.usuario!));
    });
    app.put(`${rutaBase}/:identificador/sala-espera`, async (solicitud: SolicitudReunion) =>
      servicio.cambiarEspera(reunionDe(solicitud), modoEspera.parse(solicitud.body).modo, solicitud.usuario!));

    app.get(rutaBase, (solicitud) => servicio.listar(solicitud.usuario!));

    app.post(rutaBase, async (solicitud, respuesta) => {
      const datos = datosReunion.parse(solicitud.body);
      return respuesta.code(201).send(await servicio.crear(datos, solicitud.usuario!));
    });

    app.get(`${rutaBase}/:identificador`, async (solicitud: SolicitudReunion) => servicio.obtener(reunionDe(solicitud), solicitud.usuario!));

    app.patch(`${rutaBase}/:identificador`, async (solicitud: SolicitudReunion) => {
      const datos = editarReunion.parse(solicitud.body);
      return servicio.editar(reunionDe(solicitud), datos, solicitud.usuario!);
    });

    for (const [accion, destino] of Object.entries(acciones)) {
      app.post(`${rutaBase}/:identificador/${accion}`, async (solicitud: SolicitudReunion) =>
        servicio.cambiarEstado(reunionDe(solicitud), destino, solicitud.usuario!));
    }

    app.patch(`${rutaBase}/:identificador/politicas`, async (solicitud: SolicitudReunion) => {
      const politicas = politicasReunion.parse(solicitud.body);
      return servicio.actualizarPoliticas(reunionDe(solicitud), politicas, solicitud.usuario!);
    });

    app.get(`${rutaBase}/:identificador/participantes`, async (solicitud: SolicitudReunion) =>
      servicio.participantes(reunionDe(solicitud), solicitud.usuario!));

    app.post(`${rutaBase}/:identificador/participantes/:usuarioIdentificador/retirar`, async (solicitud: SolicitudReunion) => {
      const usuarioIdentificador = idParticipante.parse(solicitud.params.usuarioIdentificador);
      return servicio.retirarParticipante(reunionDe(solicitud), usuarioIdentificador, solicitud.usuario!);
    });

    app.get(`${rutaBase}/:identificador/asistencia`, async (solicitud: SolicitudReunion) =>
      servicio.asistencia(reunionDe(solicitud), solicitud.usuario!));

    app.post(`${rutaBase}/:identificador/credencial`, async (solicitud: SolicitudReunion, respuesta) => {
      respuesta.header("Cache-Control", "no-store");
      const { aceptaGrabacion } = solicitudCredencial.parse(solicitud.body ?? {});
      return servicio.credencial(reunionDe(solicitud), aceptaGrabacion, solicitud.usuario!);
    });
  };
}
