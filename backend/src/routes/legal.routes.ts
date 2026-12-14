import { legalRepository } from "../repositories/legal/legalRepository.js";
import { crearLegalService } from "../services/legal/legalService.js";
import { legalController } from "../controllers/legal/legalController.js";

export const legalService = crearLegalService(legalRepository);
export const legalRoutes = legalController(legalService);
