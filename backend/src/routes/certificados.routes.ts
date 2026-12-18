import * as programas from '../repositories/certificados/programasRepository.js';
import { env } from '../config/env.js';
import { certificadosController } from '../controllers/certificados/certificadosController.js';
import { generarDocumento } from '../providers/certificados/constanciaPdf.js';
import { crearSeguridadAccesoRepository } from '../repositories/auth/seguridadAccesoRepository.js';
import * as certificados from '../repositories/certificados/certificadosRepository.js';
import { obtenerCurso } from '../repositories/cursos/cursosRepository.js';
import { consultarResultadoOficial, consultarResultadosOficiales, existeEvaluacionOficialPublicada } from '../repositories/evaluaciones/evaluacionesRepository.js';
import { crearCertificadosService } from '../services/certificados/certificadosService.js';

const servicio = crearCertificadosService({
  repositorio: certificados, programas,
  evaluaciones: { consultarResultadoOficial, consultarResultadosOficiales, existeEvaluacionOficialPublicada },
  // El enlace de verificación usa el origen vigente del frontend en cada emisión.
  crearConstancia: (datos, codigo, emitidoEn) => generarDocumento(datos, codigo, emitidoEn, env.FRONTEND_URL, env.carpetaFirmaDecano),
  obtenerCurso: (id) => obtenerCurso(id)
});

const acceso = crearSeguridadAccesoRepository(env);
export const registrarCertificados = certificadosController(servicio,
  ip => acceso.limitarCuenta('constancias', ip, 5, 60));

/** Proceso periódico: emite las constancias cuyo pago ya se confirmó. */
export const { liberarRetenidas } = servicio;
