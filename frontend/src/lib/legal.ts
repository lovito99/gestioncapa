/** Solo rutas privadas locales conocidas; nunca volver a login/consentimiento ni a otro origen. */
export function destinoLegalSeguro(entrada: unknown, predeterminado: string) {
  if (typeof entrada !== 'string' || !entrada.startsWith('/') || entrada.startsWith('//') || /[\\\r\n\t]/.test(entrada)) return predeterminado
  const url = new URL(entrada, 'https://gestioncapa.invalid')
  const permitida = /^\/(admin|instructor|participante|cursos|catalogo|historial|certificados|reuniones)(\/|$)/.test(url.pathname)
    || /^\/(inicio|perfil|asistencia\/marcar)\/?$/.test(url.pathname)
  if (url.origin !== 'https://gestioncapa.invalid' || !permitida) return predeterminado
  return url.pathname + url.search + url.hash
}

export function rutaTextoLegal(tipo: 'terminos' | 'privacidad', revision?: string) {
  return revision ? `/${tipo}?revision=${encodeURIComponent(revision)}` : `/${tipo}`
}
