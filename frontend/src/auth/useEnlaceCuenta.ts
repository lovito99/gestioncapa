import { useEffect, useState } from 'react'

/** Mantiene la credencial solo en memoria hasta que se envía por POST. */
export function useEnlaceCuenta() {
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'))
  useEffect(() => {
    function leerFragmento() {
      const nuevo = new URLSearchParams(window.location.hash.slice(1)).get('token')
      if (nuevo === null) return
      setToken(nuevo)
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
    leerFragmento()
    window.addEventListener('hashchange', leerFragmento)
    return () => window.removeEventListener('hashchange', leerFragmento)
  }, [])
  return [token, () => setToken(null)] as const
}
