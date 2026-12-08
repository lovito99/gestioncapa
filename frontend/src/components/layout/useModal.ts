import { useEffect, type RefObject } from 'react'

/** Comportamiento de un panel modal: toma el foco, lo retiene con Tab, se cierra con Esc y lo devuelve. */
export function useModal(abierto: boolean, onCerrar: () => void, panel: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!abierto) return
    const anterior = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onCerrar()
      if (e.key !== 'Tab' || !panel.current) return
      const elementos = panel.current.querySelectorAll<HTMLElement>('a[href], button')
      const primero = elementos[0]
      const ultimo = elementos[elementos.length - 1]
      if (e.shiftKey && (document.activeElement === primero || document.activeElement === panel.current)) {
        e.preventDefault()
        ultimo?.focus()
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault()
        primero?.focus()
      }
    }
    document.addEventListener('keydown', alPresionar)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alPresionar)
      document.body.style.overflow = ''
      anterior?.focus()
    }
  }, [abierto, onCerrar, panel])
}
