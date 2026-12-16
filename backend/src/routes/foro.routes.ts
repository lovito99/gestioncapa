import { foroController } from '../controllers/cursos/foroController.js';
import { foroRepository } from '../repositories/cursos/foroRepository.js';
import { crearForoService } from '../services/cursos/foroService.js';

export const registrarForo = foroController(crearForoService(foroRepository));
