import { z } from "zod";
import { esquemaRegistro } from "./authDto.js";

const correo = esquemaRegistro.shape.email;
const token = z.string().length(43).regex(/^[A-Za-z0-9_-]{43}$/, "El enlace no es válido.");
export const solicitudRecuperacion = z.strictObject({ email: correo });
export const confirmarRecuperacion = z.strictObject({ token, password: esquemaRegistro.shape.password });
export const editarTelefono = z.strictObject({ celular: esquemaRegistro.shape.celular });
export const solicitarCorreo = z.strictObject({
  email: correo,
  password: z.string().min(1).max(512).optional()
});
export const confirmarCorreo = z.strictObject({ token });
