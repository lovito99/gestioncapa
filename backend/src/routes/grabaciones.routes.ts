import { grabacionesController } from '../controllers/cursos/grabacionesController.js';
import type { ConsultarYoutube } from '../providers/lecciones/youtubeProvider.js';
import { grabacionesRepository } from '../repositories/cursos/grabacionesRepository.js';
import { crearGrabacionesService } from '../services/cursos/grabacionesService.js';
import { consultarYoutube } from './lecciones.routes.js';

export function registrarGrabaciones(consultar: ConsultarYoutube = consultarYoutube) {
  return grabacionesController(crearGrabacionesService(grabacionesRepository, consultar));
}
