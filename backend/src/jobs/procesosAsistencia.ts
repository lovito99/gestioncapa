import type { FastifyInstance } from "fastify";
import { purgarSustentos } from "../repositories/asistencia/asistenciaSesionRepository.js";

/** La descarga comprueba el vencimiento en cada lectura, incluso entre dos barridos. */
export function iniciarProcesosAsistencia(app: FastifyInstance) {
  let pendiente: Promise<void> | undefined;
  function revisar() {
    pendiente ??= purgarSustentos().then(cantidad => {
      if (cantidad) app.log.info({ cantidad }, "Se eliminaron sustentos vencidos.");
    }).catch(() => app.log.warn("No se completó la eliminación de sustentos. Se reintentará."))
      .finally(() => { pendiente = undefined; });
  }
  const intervalo = setInterval(revisar, 60 * 60 * 1000);
  intervalo.unref();
  app.addHook("onClose", async () => {
    clearInterval(intervalo);
    await pendiente;
  });
  revisar();
}
