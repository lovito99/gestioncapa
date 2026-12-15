import { trabajosController } from '../controllers/cursos/trabajosController.js';
import { esPdfLegible } from '../providers/cursos/trabajoPdf.js';
import { trabajosRepository } from '../repositories/cursos/trabajosRepository.js';
import { crearTrabajosService } from '../services/cursos/trabajosService.js';

export const registrarTrabajos = trabajosController(crearTrabajosService(trabajosRepository, esPdfLegible));
