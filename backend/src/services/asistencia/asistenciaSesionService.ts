import type { CambioModo, RegistroManual } from "../../dto/asistencia/asistenciaSesionDto.js";
import type { ContextoSesion, DecisionAsistencia, RegistroSesion, Sustento } from "../../entities/asistencia/asistenciaSesion.js";
import type { OperacionesSesion, asistenciaSesionRepository } from "../../repositories/asistencia/asistenciaSesionRepository.js";
import { ErrorAplicacion } from "../../shared/errorAplicacion.js";
import { tipoDocumento } from "../../shared/tipoDocumento.js";
import { ocultarDni } from "../historial/historialCalculos.js";

type Actor = { role: string; id: number };
const sinPermiso = () => new ErrorAplicacion(403, "SIN_PERMISO", "No tienes permiso para consultar esta asistencia.");
const noInscrito = () => new ErrorAplicacion(404, "NO_INSCRITO", "No se encontró la inscripción.");
const invalido = (mensaje: string) => new ErrorAplicacion(422, "VALIDACION", mensaje);
const limite = 5 * 1024 * 1024;

function bloqueo(sesion: ContextoSesion, actor: Actor) {
  if (sesion.emitida) return "Ya se emitieron constancias de este curso.";
  if (sesion.cancelada) return "La sesión o convocatoria no está disponible.";
  if (sesion.vencida && actor.role !== "admin") return "Pasaron 48 horas desde el fin de la sesión. Solo puede editar el administrador.";
  return null;
}

function leerSustento(datos: NonNullable<RegistroManual["sustento"]>): Sustento {
  const contenido = Buffer.from(datos.contenidoBase64, "base64");
  const tipo = tipoDocumento(contenido);
  const extension = datos.archivo.toLowerCase().split(".").pop();
  const esperada = tipo === "application/pdf" ? ["pdf"] : tipo === "image/png" ? ["png"] : ["jpeg","jpg"];
  if (contenido.length > limite || contenido.toString("base64") !== datos.contenidoBase64 || !tipo || !esperada.includes(extension ?? "")) {
    throw invalido("Adjunta un PDF, PNG o JPEG válido de hasta 5 MB.");
  }
  return { contenido, tipo };
}

function motivoPara(sesion: ContextoSesion, motivo: string | undefined, predeterminado: string) {
  if (sesion.vencida && !motivo) throw invalido("Indica el motivo del cambio después de las 48 horas.");
  return motivo ?? predeterminado;
}

function decision(sesion: ContextoSesion, previo: RegistroSesion, cambio: RegistroManual, actor: Actor, ip: string): DecisionAsistencia {
  const justifica = cambio.estado === "JUSTIFICADA";
  if (justifica !== Boolean(cambio.tipoJustificacion) || (!justifica && cambio.sustento)) {
    throw invalido("Indica el tipo y adjunta un sustento solo para una justificación.");
  }
  if (cambio.sustento && sesion.sustentoVencido) throw invalido("El periodo para conservar sustentos ya terminó.");
  const sinEvidencia = cambio.estado === "PRESENTE" && !previo.tieneEvidencia;
  if (sinEvidencia && !cambio.confirmarSinEvidencia) {
    throw new ErrorAplicacion(409, "CONFIRMACION_REQUERIDA", "Confirma la presencia sin registro de QR ni conexión a la sala.");
  }
  const corregida = sesion.modo === "AUTOMATICA" || previo.registrado;
  return {
    autor: actor.id, ip, participanteId: cambio.participanteId, anterior: previo.estado, nuevo: cambio.estado,
    corregida, sinEvidencia, tipo: cambio.tipoJustificacion ?? null,
    motivo: motivoPara(sesion, cambio.motivo, corregida ? "Corrección de lista manual" : "Registro manual"),
    sustento: cambio.sustento ? leerSustento(cambio.sustento) : null
  };
}

export function crearAsistenciaSesionService(repo: typeof asistenciaSesionRepository) {
  function enSesion<T>(id: string, actor: Actor, escritura: boolean,
    trabajo: (tx: OperacionesSesion, sesion: ContextoSesion) => Promise<T>) {
    return repo.enSesion(id, escritura, async tx => {
      const sesion = await tx.contexto();
      if (!sesion) throw new ErrorAplicacion(404, "CLASE_NO_EXISTE", "La sesión no existe.");
      if (actor.role !== "admin" && (actor.role !== "instructor" || sesion.instructor !== String(actor.id))) throw sinPermiso();
      const motivo = bloqueo(sesion, actor);
      if (escritura && motivo) throw new ErrorAplicacion(409, "ASISTENCIA_BLOQUEADA", motivo);
      return trabajo(tx, sesion);
    });
  }

  async function lista(tx: OperacionesSesion, sesion: ContextoSesion, actor: Actor) {
    const motivoBloqueo = bloqueo(sesion, actor);
    return { modo: sesion.modo, puedeEditar: !motivoBloqueo, motivoBloqueo,
      requiereMotivo: sesion.vencida && actor.role === "admin", registros: await tx.registros() };
  }

  return {
    obtener: (id: string, actor: Actor) => enSesion(id, actor, false, (tx, sesion) => lista(tx, sesion, actor)),
    cambiarModo(id: string, actor: Actor, ip: string, datos: CambioModo) {
      return enSesion(id, actor, true, async (tx, sesion) => {
        if (sesion.modo !== datos.modo) await tx.cambiarModo(sesion.modo, datos.modo, {
          autor: actor.id, ip, motivo: motivoPara(sesion, datos.motivo, "Configuración de la sesión")
        });
        return lista(tx, { ...sesion, modo: datos.modo }, actor);
      });
    },
    guardar(id: string, actor: Actor, ip: string, cambios: RegistroManual[], manual: boolean) {
      return enSesion(id, actor, true, async (tx, sesion) => {
        if (manual && sesion.modo !== "MANUAL") throw new ErrorAplicacion(409, "REGISTRO_AUTOMATICO", "Activa el registro manual para guardar la lista.");
        const inscritos = new Map((await tx.registros()).map(fila => [fila.participante.id, fila]));
        let bytes = 0;
        for (const cambio of cambios) {
          const previo = inscritos.get(cambio.participanteId);
          if (!previo) throw noInscrito();
          const datos = decision(sesion, previo, cambio, actor, ip);
          bytes += datos.sustento?.contenido.length ?? 0;
          if (bytes > limite * 4) throw invalido("Los archivos de la lista superan 20 MB.");
          // Reenviar una lista no convierte el primer pase en una corrección.
          if (manual && previo.registrado && cambio.estado === previo.estado) {
            if (cambio.estado !== "JUSTIFICADA") continue;
            if (cambio.tipoJustificacion === previo.medio &&
              await tx.mismaJustificacion(cambio.participanteId, cambio.motivo, datos.sustento)) continue;
          }
          await tx.guardar(datos);
        }
        return lista(tx, sesion, actor);
      });
    },
    historial(id: string, actor: Actor, persona: string) {
      return enSesion(id, actor, false, async tx => {
        if (!(await tx.registros()).some(fila => fila.participante.id === persona)) throw noInscrito();
        return tx.historial(persona);
      });
    },
    sustento(id: string, actor: Actor, persona: string, cambio: string) {
      return enSesion(id, actor, false, async tx => {
        const archivo = await tx.sustento(persona, cambio);
        if (!archivo) throw new ErrorAplicacion(404, "SIN_SUSTENTO", "El sustento no está disponible.");
        return archivo;
      });
    },
    reporte: repo.reporte,
    async detalle(id: string, actor: Actor) {
      const detalle = await repo.detalle(id,actor.id);
      if (!detalle) throw noInscrito();
      return detalle;
    },
    async planilla(id: string, actor: Actor, curso: boolean) {
      const filas = await repo.planilla(id, curso, actor.role === "admin" ? null : actor.id);
      if (!filas) throw sinPermiso();
      if (!filas.length) throw new ErrorAplicacion(409, "SIN_REGISTROS", "Todavía no hay registros de asistencia.");
      return filas.map(f => [f.fecha, f.sesion, f.nombre, ocultarDni(f.dni) ?? "Sin DNI",
        f.estado + (f.corregida || f.estado === "JUSTIFICADA" ? "*" : "")]);
    }
  };
}
