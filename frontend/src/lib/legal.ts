/** Solo rutas privadas locales conocidas; nunca volver a login/consentimiento ni a otro origen. */
export function destinoLegalSeguro(entrada: unknown, predeterminado: string) {
  if (typeof entrada !== 'string' || !entrada.startsWith('/') || entrada.startsWith('//') || /[\\\r\n]/.test(entrada)) return predeterminado
  const url = new URL(entrada, 'https://gestioncapa.invalid')
  if (url.origin !== 'https://gestioncapa.invalid'
    || !/^\/(admin|instructor|participante|cursos|catalogo|historial|certificados|reuniones)(\/|$)/.test(url.pathname)) return predeterminado
  return url.pathname + url.search + url.hash
}
