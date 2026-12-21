import { z } from "zod";

export const rutaAsistencia = "/api/clases/:id/asistencia";
export const idAsistencia = z.string().regex(/^[1-9]\d{0,14}$/);
const motivo = z.string().trim().min(1, "Indica el motivo.").max(500);
export const modoAsistencia = z.strictObject({
  modo: z.enum(["AUTOMATICA", "MANUAL"]), motivo: motivo.optional()
});
const campos = {
  estado: z.enum(["PRESENTE", "AUSENTE", "JUSTIFICADA"]),
  confirmarSinEvidencia: z.boolean().optional(),
  tipoJustificacion: z.enum(["PERMISO_PREVIO", "JUSTIFICACION_POSTERIOR"]).optional(),
  sustento: z.strictObject({
    archivo: z.string().min(1).max(255), contenidoBase64: z.string().min(4).max(6990508)
  }).optional()
};
export const correccion = z.strictObject({ ...campos, motivo });
const registro = z.strictObject({ ...campos, participanteId: idAsistencia, motivo: motivo.optional() });
export const listaManual = z.strictObject({
  registros: z.array(registro).min(1).refine(
    filas => new Set(filas.map(fila => fila.participanteId)).size === filas.length, "Hay participantes repetidos."
  )
});
export const filtroSesiones = z.object({ filtro: z.enum(["TODAS", "MANUAL", "CORREGIDAS"]).default("TODAS") });
export const formatoPlanilla = z.enum(["pdf", "xlsx"]);
export type RegistroManual = z.infer<typeof registro>;
export type CambioModo = z.infer<typeof modoAsistencia>;
