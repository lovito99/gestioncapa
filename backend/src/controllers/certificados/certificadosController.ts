import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { anulacionEntrada, cierreEntrada, codigoCertificado, consultaConstancias, correccionEntrada, evaluacionInscripcionEntrada, excepcionEntrada, programaEntrada } from '../../dto/certificados/certificadoDto.js';
import { idCurso } from '../../dto/cursos/cursoDto.js';
import type { CertificadosService } from '../../services/certificados/certificadosService.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';

type ConId = FastifyRequest<{ Params: { id: string } }>;
type ConCodigo = FastifyRequest<{ Params: { codigo: string } }>;

function validarId(id: string) {
  if (!idCurso.safeParse(id).success) throw new ErrorAplicacion(404, 'CURSO_NO_EXISTE', 'El curso no existe.');
}

function codigoDe(request: ConCodigo, publico = false) {
  const resultado = codigoCertificado.safeParse(request.params.codigo);
  if (!resultado.success) throw new ErrorAplicacion(404, 'CERTIFICADO_NO_EXISTE',
    publico ? 'No encontramos un certificado con ese código.' : 'No encontramos ese certificado.');
  return resultado.data;
}

export function certificadosController(servicio: CertificadosService, limitarConsulta: (ip: string) => Promise<number>): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', async (request, reply) => { reply.header('Cache-Control', 'no-store'); });

    app.get('/api/cursos/:id/cierre', async (request: ConId) => {
      validarId(request.params.id); return servicio.vistaCierre(request.params.id, request.usuario!);
    });
    app.post('/api/cursos/:id/cerrar', async (request: ConId) => {
      validarId(request.params.id); const datos = cierreEntrada.parse(request.body ?? {});
      return servicio.cerrarCurso(request.params.id, request.usuario!, datos.excepciones);
    });
    app.get('/api/cursos/:id/certificados', async (request: ConId) => {
      validarId(request.params.id); return servicio.vistaCierre(request.params.id, request.usuario!, true);
    });
    app.post('/api/cursos/:id/evaluar-inscripcion', async (request: ConId) => {
      validarId(request.params.id);
      const { agremiadoId } = evaluacionInscripcionEntrada.parse(request.body);
      return servicio.evaluarInscripcion(request.params.id, agremiadoId, request.usuario!);
    });
    app.post('/api/cursos/:id/excepciones', async (request: ConId, reply) => {
      validarId(request.params.id);
      const datos = excepcionEntrada.parse(request.body);
      const certificado = await servicio.excepcionCerrado(request.params.id, datos.agremiadoId, datos.motivo, request.usuario!);
      return reply.code(201).send({ codigo: certificado.codigo, retenida: certificado.retenida, ...('pagoId' in certificado ? { pagoId: certificado.pagoId } : {}) });
    });

    app.get('/api/admin/programas', async () => servicio.listarProgramas());
    app.post('/api/admin/programas', async (request, reply) => {
      const programa = await servicio.crearPrograma(programaEntrada.parse(request.body), request.usuario!.id);
      return reply.code(201).send(programa);
    });
    app.get('/api/mis-programas/certificados', async request => servicio.programasPropios(request.usuario!.id));

    app.post('/api/publico/constancias/consulta', { bodyLimit: 1024 }, async (request, reply) => {
      const espera = await limitarConsulta(request.ip);
      if (espera > 0) {
        reply.header('Retry-After', String(espera));
        throw new ErrorAplicacion(429, 'DEMASIADAS_CONSULTAS', 'Espera un momento e inténtalo de nuevo.');
      }
      const { dni, primerApellido } = consultaConstancias.parse(request.body);
      return servicio.consultarPorDni(dni, primerApellido);
    });

    app.get('/api/certificados/:codigo', async (request: ConCodigo) => servicio.verificar(codigoDe(request, true)));

    for (const archivo of [false, true]) app.get(`/api/certificados/:codigo/${archivo ? 'archivo' : 'documento'}`, async (request: ConCodigo, reply) => {
      const certificado = await servicio.documento(codigoDe(request), request.usuario!, archivo);
      if (archivo) {
        const nombre = certificado.datos.tipo === 'PARTICIPACION' ? 'constancia' : 'certificado';
        return reply.type('application/pdf').header('Content-Disposition', `attachment; filename="${nombre}-${certificado.codigo}.pdf"`).send(certificado.archivo);
      }
      return { ...certificado.datos, codigo: certificado.codigo, estado: certificado.estado, reemplazadoPor: certificado.reemplazadoPor, emitidoEn: certificado.emitidoEn };
    });

    app.post('/api/certificados/:codigo/anular', async (request: ConCodigo, reply) => {
      const datos = anulacionEntrada.parse(request.body);
      await servicio.modificarCertificado(codigoDe(request), request.usuario!, datos.motivo);
      return reply.code(204).send();
    });
    app.post('/api/certificados/:codigo/corregir', async (request: ConCodigo, reply) => {
      const datos = correccionEntrada.parse(request.body);
      return reply.code(201).send(await servicio.modificarCertificado(codigoDe(request), request.usuario!, datos.motivo, datos.nombre));
    });
  };
}
