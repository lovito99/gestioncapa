import type { EstadoAsistencia } from "../../entities/asistencia/asistenciaSesion.js";
import type { PlanillaAsistencia } from "../../entities/asistencia/planillaAsistencia.js";
import type { planillaAsistencia } from "../../providers/asistencia/planillaAsistencia.js";
import type { planillaAsistenciaRepository } from "../../repositories/asistencia/planillaAsistenciaRepository.js";
import { ErrorAplicacion } from "../../shared/errorAplicacion.js";
import { ocultarDni } from "../historial/historialCalculos.js";

type Datos = NonNullable<Awaited<ReturnType<typeof planillaAsistenciaRepository.leer>>>;
const estados = { PRESENTE: "Presente", AUSENTE: "Ausente", JUSTIFICADA: "Justificada" };
const medios = {
  QR: "QR en el aula", QR_PUERTA: "QR en la puerta", DNI: "DNI en la puerta",
  VIRTUAL: "Sala virtual", MANUAL: "Manual"
};

function estadoDe(marca: { estado: EstadoAsistencia; corregida: boolean }, breve: boolean) {
  const texto = estados[marca.estado];
  const distintivo = marca.corregida || marca.estado === "JUSTIFICADA" ? "*" : "";
  return (breve ? texto.charAt(0) : texto) + distintivo;
}

function preparar(datos: Datos): PlanillaAsistencia {
  const { curso, descarga, tipo } = datos;
  if (tipo === "sesion") {
    return { tipo, curso, descarga, detalle: "Sesión: " + datos.sesion,
      filas: datos.filas.map(f => ({
        nombre: f.nombre, dni: ocultarDni(f.dni) ?? "Sin DNI", estado: estadoDe(f, false),
        hora: f.hora ?? "—", medio: f.origen ? medios[f.origen] : "—"
      })) };
  }
  return { tipo, curso, descarga, detalle: `Periodo: ${datos.sesiones[0]!.fecha} al ${datos.sesiones.at(-1)!.fecha}`,
    sesiones: datos.sesiones.map(s => s.nombre),
    filas: datos.filas.map(f => ({
      nombre: f.nombre, dni: ocultarDni(f.dni) ?? "Sin DNI", marcas: f.marcas.map(m => estadoDe(m, true)),
      porcentaje: f.computables ? Math.round(f.presentes * 10000 / f.computables) / 100 : 0
    })) };
}

export function crearPlanillaAsistenciaService(repo: typeof planillaAsistenciaRepository, generar: typeof planillaAsistencia) {
  return async (id: string, actor: { id: number; role: string }, porCurso: boolean, formato: "pdf" | "xlsx") => {
    const datos = await repo.leer(id, porCurso, actor.role === "admin" ? null : actor.id);
    if (!datos) throw new ErrorAplicacion(403, "SIN_PERMISO", "No tienes permiso para descargar esta asistencia.");
    if (!datos.filas.length) throw new ErrorAplicacion(409, "SIN_REGISTROS", "No hay datos de asistencia para descargar.");
    const nombre = `${porCurso ? "planilla" : "asistencia"}-${id}.${formato}`;
    const archivo = await generar(preparar(datos), formato);
    await repo.auditar(actor.id, datos.fecha, nombre);
    return { ...archivo, nombre };
  };
}
