/** HU-60 · Estado simulado de la fecha límite de pago (contrato en docs/esp/contratoSprint5Frontend.md). */
export const limitesPago = new Map<string, string>()
/** Claves `curso:usuario` de quienes perdieron el cupo al vencer el plazo. */
export const cuposLiberados = new Set<string>()

export const pagoCerrado = (cursoId: string) => {
  const limite = limitesPago.get(cursoId)
  return !!limite && Date.parse(limite) <= Date.now()
}

export function plazoPagoDemo(cursoId: string, usuarioId?: string) {
  const limite = limitesPago.get(cursoId)
  return limite ? { limite, cerrado: pagoCerrado(cursoId), cupoLiberado: cuposLiberados.has(`${cursoId}:${usuarioId}`) } : null
}

/** El límite del curso manda cuando llega antes que el plazo contado desde la inscripción. */
export function vencimientoMasProximo(venceEn: string | null | undefined, limite: string | undefined) {
  if (!limite) return venceEn ?? null
  return venceEn && Date.parse(venceEn) < Date.parse(limite) ? venceEn : limite
}
