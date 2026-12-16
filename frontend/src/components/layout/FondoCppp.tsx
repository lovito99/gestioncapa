import franja from '@/assets/franjaAndina.png'
import marca from '@/assets/marcaAgua.png'

/** Figma 14/12: franjas andinas a los lados y marca de agua en las pantallas de acceso. */
export function FondoCppp() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#faf5ee]">
      <div className="absolute inset-y-0 left-0 hidden w-14 bg-repeat-y sm:block" style={{ backgroundImage: `url(${franja})`, backgroundSize: '56px auto' }} />
      <div className="absolute inset-y-0 right-0 hidden w-3.5 bg-repeat-y sm:block" style={{ backgroundImage: `url(${franja})`, backgroundSize: '56px auto' }} />
      <img src={marca} alt="" width={381} height={520} className="absolute right-12 bottom-0 hidden translate-y-1/4 lg:block" />
    </div>
  )
}
