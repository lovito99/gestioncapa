export function rutaConsentimiento(destino: string) {
  return `/consentimiento?${new URLSearchParams({ desde: destino })}`
}

export function retornoConsentimiento(destino: string | null) {
  if (!destino?.startsWith('/') || destino.startsWith('//') || destino.includes('\\')) return '/inicio'
  if (Array.from(destino).some(caracter => caracter.charCodeAt(0) < 32)) return '/inicio'
  const { pathname, search, hash } = new URL(destino, 'https://app.invalid')
  if (pathname.startsWith('//') || pathname.replace(/\/+$/, '') === '/consentimiento') return '/inicio'
  return `${pathname}${search}${hash}`
}
