import type { FastifyInstance } from 'fastify';
import { vencerReservas } from '../repositories/cursos/inscripcionesRepository.js';
import { liberarRetenidas } from '../routes/certificados.routes.js';
import { recuperarOperaciones } from '../routes/pagos.routes.js';
import { enviarNotificacionesPago } from '../routes/pagos.routes.js';
import { eliminarVouchersVencidos } from '../repositories/pagos/vouchersRepository.js';
import { procesarColaCorreo } from '../routes/notificaciones.routes.js';
import { revisarCuposMinimos } from '../repositories/cursos/convocatoriasRepository.js';

export async function procesarAccesoCobro() {
  return {cursosRevisados:await vencerReservas(),constanciasEmitidas:await liberarRetenidas()};
}
export function iniciarProcesosCobro(app:FastifyInstance) {
  let acceso:Promise<void>|null=null;
  let pagos:Promise<void>|null=null;
  let recibos:Promise<void>|null=null;
  const revisarAcceso=()=>{
    if (acceso) return;
    acceso=procesarAccesoCobro().then(resultado=>{
      if (resultado.cursosRevisados || resultado.constanciasEmitidas) app.log.info(resultado,'Procesadas reservas y entregas de constancias.');
    }).catch(()=>app.log.error('No se pudieron procesar reservas y constancias. Se reintentará el ciclo.')).finally(()=>{acceso=null;});
  };
  const revisarPagos=()=>{
    if (pagos) return;
    pagos=recuperarOperaciones().then(resultado=>{
      if (resultado.pendientes) app.log.warn(resultado,'Existen operaciones de pago pendientes de conciliación.');
    }).catch(()=>app.log.error('No se pudo revisar la conciliación de pagos. Se reintentará el ciclo.')).finally(()=>{pagos=null;});
  };
  const revisarRecibos=()=>{
    if(recibos) return;
    recibos=Promise.allSettled([enviarNotificacionesPago(),procesarColaCorreo('cursos'),eliminarVouchersVencidos(),revisarCuposMinimos()])
      .then(([pagos, cursos, vouchers, convocatorias])=>{
        const total = (resultado: PromiseSettledResult<number>) => resultado.status === 'fulfilled' ? resultado.value : 0;
        if (total(pagos) || total(cursos) || total(vouchers) || total(convocatorias)) {
          app.log.info({ correosPago: total(pagos), correosCurso: total(cursos), vouchersEliminados: total(vouchers), avisosCupo: total(convocatorias) }, 'Procesados avisos y retención de vouchers.');
        }
        if ([pagos, cursos, vouchers, convocatorias].some(resultado => resultado.status === 'rejected')) {
          app.log.error('Falló un proceso de correo, retención o convocatoria. Se reintentará el ciclo.');
        }
      }).finally(()=>{recibos=null;});
  };
  const intervaloAcceso=setInterval(revisarAcceso,30000);
  const intervaloPagos=setInterval(revisarPagos,60000);
  const intervaloRecibos=setInterval(revisarRecibos,30000);
  intervaloAcceso.unref(); intervaloPagos.unref();intervaloRecibos.unref();
  app.addHook('onClose',async()=>{
    clearInterval(intervaloAcceso);clearInterval(intervaloPagos);clearInterval(intervaloRecibos);
    await Promise.allSettled([acceso,pagos,recibos].filter((tarea):tarea is Promise<void>=>tarea!==null));
  });
  revisarAcceso(); revisarPagos();revisarRecibos();
}
