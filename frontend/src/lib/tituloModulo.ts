/** «Módulo 2 · Práctica»; si el nombre ya empieza con «Módulo N» no se repite. */
export const tituloModulo = (modulo: { orden: number; titulo: string }) =>
  /^módulo\s+\d+/i.test(modulo.titulo) ? modulo.titulo : `Módulo ${modulo.orden} · ${modulo.titulo}`
