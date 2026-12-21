import { resultadoPadron } from "../../entities/cursos/afiliacion.js";
import { randomUUID } from "node:crypto";
import { aCentimos } from "../../dto/cursos/cobroDto.js";
import type { Afiliacion, ResultadoPadron, Impedimento, OfertaCurso, ResultadoInscripcion, TipoPrecio } from "../../entities/cursos/curso.js";
import type { InscripcionesRepository, InscripcionTransaccion } from "../../repositories/cursos/inscripcionesRepository.js";

export type InscripcionServiceDeps = {
  repositorio: InscripcionesRepository;
  /** Se lee en cada inscripción: la política de inscripción externa puede cambiar sin reiniciar. */
  configuracion: { inscripcionExternaHabilitada: boolean };
};

const impedimentosInscripcion = {
  DNI_REQUERIDO: { estado: 403, mensaje: "Registra tu DNI con el CPPP para poder inscribirte." },
  PADRON_NO_DISPONIBLE: { estado: 503, mensaje: "El padrón del CPPP no está disponible. Puedes solicitar una verificación." },
  AFILIACION_INHABILITADA: { estado: 403, mensaje: "No pudimos completar tu inscripción. Acude al CPPP." },
  AFILIACION_NO_VERIFICADA: { estado: 403, mensaje: "Valida el vínculo de tu cuenta con el CPPP para inscribirte." },
  PRECIO_GENERAL_NO_CONFIGURADO: { estado: 409, mensaje: "El administrador debe configurar el precio general de este curso." }
} as const;
type CodigoImpedimento = keyof typeof impedimentosInscripcion;

const impedir = (codigo: CodigoImpedimento): { impedimentoInscripcion: Impedimento } =>
  ({ impedimentoInscripcion: { codigo, ...impedimentosInscripcion[codigo] } });

export function precioDelTitular(tipo: TipoPrecio, importe: number, dni: string | null) {
  return { tipo, importe, dniParcial: dni ? `•••• ${dni.slice(-4)}` : null, enPadron: tipo === "COLEGIADO" };
}

export type Cotizacion = { miPrecio: ReturnType<typeof precioDelTitular> } | { impedimentoInscripcion: Impedimento };

/** Tarifa del titular según el padrón vigente: colegiado habilitado o precio general. */
export async function cotizar(afiliacionDe: (dni: string, usuarioId: number) => Promise<Afiliacion | undefined>,
  curso: Pick<OfertaCurso, "costo" | "precioGeneral">, usuarioId: number, dni: string | null): Promise<Cotizacion> {
  const resultado = await verificar(afiliacionDe, usuarioId, dni);
  return tarifaVerificada(resultado, curso, dni);
}

async function verificar(afiliacionDe: InscripcionTransaccion["afiliacion"], usuarioId: number, dni: string | null): Promise<ResultadoPadron> {
  return resultadoPadron(Boolean(dni), dni ? await afiliacionDe(dni, usuarioId) : undefined);
}

function tarifaVerificada(resultado: ResultadoPadron, curso: Pick<OfertaCurso, "costo" | "precioGeneral">, dni: string | null): Cotizacion {
  if (resultado === "SIN_DNI") return impedir("DNI_REQUERIDO");
  if (resultado === "NO_DISPONIBLE") return impedir("PADRON_NO_DISPONIBLE");
  if (resultado === "INHABILITADO") return impedir("AFILIACION_INHABILITADA");
  if (resultado === "SIN_VINCULO") return impedir("AFILIACION_NO_VERIFICADA");
  if (resultado === "HABILITADO") return { miPrecio: precioDelTitular("COLEGIADO", curso.costo, dni) };
  const general = curso.precioGeneral ?? (curso.costo === 0 ? 0 : null);
  if (general === null) return impedir("PRECIO_GENERAL_NO_CONFIGURADO");
  return { miPrecio: precioDelTitular("GENERAL", general, dni) };
}

function estadoTrasRevision(resultado: ResultadoInscripcion) {
  if (typeof resultado === "object" && resultado.estado === 403) return "RECHAZADA";
  if (resultado === "INSCRITO" || resultado === "INSCRITO_PENDIENTE" || resultado === "YA_INSCRITO"
    || resultado === "YA_TERMINADO" || resultado === "YA_PENDIENTE") return "COMPLETADA";
  return "RECONFIRMAR";
}

type ReservaPaquete = { intentoId: string; plazo: number; precio: number };
type AltaTardia = { autorId: number; administrador: boolean; motivo: string };
type OpcionesAlta = {
  versionCobro?: number | undefined; tipoPrecio?: TipoPrecio | undefined;
  revisorId?: number; paquete?: ReservaPaquete; tardia?: AltaTardia;
};

export function crearInscripcionService({ repositorio, configuracion }: InscripcionServiceDeps) {
  async function tramitar(tx: InscripcionTransaccion, cursoId: string, usuarioId: number,
    { versionCobro, tipoPrecio, revisorId, paquete, tardia }: OpcionesAlta): Promise<ResultadoInscripcion> {
    // El bloqueo del curso serializa todas las solicitudes a la última plaza.
    const curso = await tx.bloquearCurso(cursoId, usuarioId);
    if (!curso) return "NO_EXISTE";
    if (tardia && !tardia.administrador && curso.instructorId !== String(tardia.autorId)) return "SIN_PERMISO";
    const persona = await tx.agremiadoActivo(usuarioId);
    if (!persona) return "SIN_PERMISO";
    if (curso.estado !== "PUBLICADO") return "NO_PUBLICADO";
    await tx.cancelarReservasVencidas(cursoId);
    const inscripcion = await tx.inscripcionActual(cursoId, usuarioId);
    if (inscripcion && inscripcion.estado !== "CANCELADA") {
      return inscripcion.estado === "TERMINADO" ? "YA_TERMINADO" : inscripcion.estado === "PENDIENTE_PAGO" ? "YA_PENDIENTE" : "YA_INSCRITO";
    }
    if (tardia && !curso.inscripcionesCerradas) return { codigo: "INSCRIPCIONES_ABIERTAS", estado: 409,
      mensaje: "El colegiado aún puede inscribirse directamente." };
    if (!tardia && curso.inscripcionesCerradas) return { codigo: "INSCRIPCIONES_CERRADAS", estado: 409,
      mensaje: "Inscripciones cerradas: comunícate con el instructor." };
    if (curso.pagoCerrado) return { codigo: "PAGO_CERRADO", estado: 409, mensaje: "El plazo de pago del curso terminó." };
    if (curso.estadoConvocatoria === 'POSTERGADA' || curso.estadoConvocatoria === 'CANCELADA') {
      return { codigo: 'CONVOCATORIA_SUSPENDIDA', estado: 409, mensaje: 'La convocatoria está suspendida y no admite inscripciones.' };
    }
    if (curso.previoPendiente) return { codigo: 'CURSO_PREVIO_PENDIENTE', estado: 409,
      mensaje: `Completa «${curso.previoPendiente}» antes de inscribirte.` };
    const modalidadCobro = curso.modalidadCobro ?? (curso.costo === 0 ? "GRATUITO" : null);
    if (!modalidadCobro) return "COBRO_NO_CONFIGURADO";
    if ((versionCobro !== undefined && versionCobro !== curso.versionCobro) || (!tardia && modalidadCobro !== "GRATUITO" && versionCobro === undefined)) return "COBRO_MODIFICADO";

    if (revisorId === undefined && await tx.verificaciones.estado(cursoId, usuarioId) === "PENDIENTE") return "PENDIENTE_VERIFICACION";
    const sobrecupo = await tx.contarInscritos(cursoId) >= curso.cupos;
    if (sobrecupo && !tardia?.administrador) return "SIN_CUPOS";

    const resultado = await verificar(tx.afiliacion, usuarioId, persona.dni);
    const externos = configuracion.inscripcionExternaHabilitada;
    // El alta asistida solo corresponde al propio titular habilitado y vinculado.
    if (tardia && resultado === "NO_DISPONIBLE") return impedir("PADRON_NO_DISPONIBLE").impedimentoInscripcion;
    await tx.verificaciones.registrar({
      cursoId, usuarioId, versionCobro: curso.versionCobro, tipoPrecio: tipoPrecio ?? null, admiteExternos: externos
    }, resultado, revisorId);
    if (resultado === "NO_DISPONIBLE") return "PENDIENTE_VERIFICACION";
    if (tardia && resultado !== "HABILITADO") return { codigo: "NO_HABILITADO", estado: 403,
      mensaje: "El colegiado no está habilitado o su cuenta no está vinculada al padrón." };
    if (!externos && resultado === "NO_ENCONTRADO") return impedir("AFILIACION_INHABILITADA").impedimentoInscripcion;
    const cotizacion = tarifaVerificada(resultado, curso, persona.dni);
    if ("impedimentoInscripcion" in cotizacion) return cotizacion.impedimentoInscripcion;
    const tarifa = externos ? cotizacion.miPrecio.tipo : null;
    if (!tardia && ((tipoPrecio ?? null) !== tarifa || (externos && versionCobro === undefined))) return "COBRO_MODIFICADO";
    const importe = cotizacion.miPrecio.importe;

    const pendiente = modalidadCobro === "PREVIO";
    const intentoId = paquete?.intentoId ?? randomUUID();
    const importeCentimos = paquete?.precio ?? aCentimos(importe);
    await tx.registrarIntento({ intentoId, cursoId, usuarioId, modalidadCobro, importeCentimos, versionCobro: curso.versionCobro,
      ...(tardia && { tardia: { autorId: tardia.autorId, motivo: tardia.motivo, sobrecupo } }),
      plazoPagoMinutos: paquete?.plazo ?? curso.plazoPagoMinutos, pendiente, tipoPrecio: tarifa });
    if (paquete) return "INSCRITO_PENDIENTE";
    if (pendiente) await tx.crearObligacionPago({ cursoId, usuarioId, intentoId, importeCentimos });
    else await tx.confirmarAcceso(cursoId, usuarioId, intentoId);
    return pendiente ? "INSCRITO_PENDIENTE" : "INSCRITO";
  }

  return {
    cotizar,

    /** Los externos solo se admiten con la política habilitada y un padrón vigente. */
    async admiteInscripcionExterna() {
      if (!configuracion.inscripcionExternaHabilitada) return false;
      return repositorio.padronVigente();
    },

    dniDe: (usuarioId: number) => repositorio.dniDe(usuarioId),
    afiliacionDe: (dni: string, usuarioId: number) => repositorio.afiliacion(dni, usuarioId),

    inscribir(cursoId: string, usuarioId: number, versionCobro?: number, tipoPrecio?: TipoPrecio): Promise<ResultadoInscripcion> {
      return repositorio.enTransaccion(tx => tramitar(tx, cursoId, usuarioId, { versionCobro, tipoPrecio }));
    },

    inscribirTarde(cursoId: string, usuarioId: number, tardia: AltaTardia) {
      return repositorio.enTransaccion(tx => tramitar(tx, cursoId, usuarioId, { tardia }));
    },

    reservarEnPaquete(tx: InscripcionTransaccion, cursoId: string, usuarioId: number, version: number, reserva: ReservaPaquete) {
      const tarifa = configuracion.inscripcionExternaHabilitada ? "COLEGIADO" : undefined;
      return tramitar(tx, cursoId, usuarioId, { versionCobro: version, tipoPrecio: tarifa, paquete: reserva });
    },

    estadoRevision: repositorio.estadoRevision,
    pendientesDeCurso: repositorio.pendientesDeCurso,

    revisar(cursoId: string, id: string, revisorId: number) {
      return repositorio.enTransaccion(async tx => {
        const solicitud = await tx.verificaciones.bloquear(cursoId, id);
        if (!solicitud) return "YA_REVISADA" as const;
        const resultado = solicitud.admiteExternos !== configuracion.inscripcionExternaHabilitada
          ? "COBRO_MODIFICADO"
          : await tramitar(tx, cursoId, solicitud.usuarioId, { versionCobro: solicitud.versionCobro, tipoPrecio: solicitud.tipoPrecio ?? undefined, revisorId });
        if (resultado === "PENDIENTE_VERIFICACION") return "PENDIENTE" as const;
        const estado = estadoTrasRevision(resultado);
        await tx.verificaciones.resolver(id, estado);
        return estado;
      });
    }
  };
}

export type InscripcionService = ReturnType<typeof crearInscripcionService>;
