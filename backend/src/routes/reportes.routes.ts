import { reportesController } from "../controllers/reportes/reportesController.js";
import * as archivosReporte from "../providers/reportes/archivosReporte.js";
import * as repositorioReportes from "../repositories/reportes/reportesRepository.js";
import { crearReportesService } from "../services/reportes/reportesService.js";

export const registrarReportes = reportesController(crearReportesService(repositorioReportes, archivosReporte));
