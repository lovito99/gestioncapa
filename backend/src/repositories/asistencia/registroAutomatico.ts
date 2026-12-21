/** Las marcas de QR, puerta y sala no admiten motivo. Al vencer el plazo se usa la corrección administrativa. */
export const admiteMarcaAutomatica = (sesion: string) =>
  `not "plazoAsistenciaVencido"(${sesion}.fecha,${sesion}.hora_fin)
   and not exists(select 1 from certificados_curso cert where cert.curso_id=${sesion}.curso_id)`;
