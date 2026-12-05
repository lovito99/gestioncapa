import { env } from "../config/env.js";
import { inicioController } from "../controllers/inicio/inicioController.js";
import { leerInicio } from "../repositories/inicio/inicioRepository.js";

export const registrarInicio = inicioController((rol, id) => leerInicio(rol, id, env.pagosEntorno));
