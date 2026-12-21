/**
 * Capacidades de la API real y la simulación (docs/esp/contratoSprint5Frontend.md).
 * MSW las muestra siempre. Con la API real, las pendientes de integración requieren
 * activación explícita porque los esquemas estrictos rechazan campos desconocidos.
 */
const demo = import.meta.env.VITE_USE_MOCKS === 'true'
const activa = (variable: unknown) => demo || variable === 'true'

export const capacidades = {
  /** HU-59 está integrada. Se puede desactivar para servidores anteriores. */
  datosAcademicos: demo || import.meta.env.VITE_DATOS_ACADEMICOS !== 'false',
  /** HU-60 */
  plazoPago: demo || import.meta.env.VITE_PLAZO_PAGO !== 'false',
  /** HU-61 */
  constanciasDni: demo || import.meta.env.VITE_CONSTANCIAS_DNI !== 'false',
  /** Rediseño · «Quitar» en «Material del curso» del instructor */
  quitarMaterial: activa(import.meta.env.VITE_QUITAR_MATERIAL),
  /** Rediseño · la cuenta creada por el administrador entra con contraseña temporal */
  contrasenaTemporal: activa(import.meta.env.VITE_CONTRASENA_TEMPORAL),
  /** Rediseño · destinatario y «Reintentar» en los correos con error */
  reintentoCorreo: activa(import.meta.env.VITE_REINTENTO_CORREO),
  // Subtareas del Sprint 5 (docs/esp/contratoSubtareasSprint5.md)
  /** HU-21 */
  sedes: activa(import.meta.env.VITE_SEDES),
  // Figma 14/12 (docs/esp/contratoFigmaDiciembre.md)
  /** Asistencia de la sesión, correcciones, descargas y justificaciones */
  asistenciaSesion: demo || import.meta.env.VITE_ASISTENCIA_SESION !== 'false',
  /** Enlace de invitado a la sala virtual */
  invitadosSala: demo || import.meta.env.VITE_INVITADOS_SALA !== 'false',
  /** Inscripción tardía por el instructor */
  inscripcionTardia: demo || import.meta.env.VITE_INSCRIPCION_TARDIA !== 'false',
  /** «Inscripciones hasta» y aviso de inscripciones cerradas */
  cierreInscripciones: demo || import.meta.env.VITE_CIERRE_INSCRIPCIONES !== 'false',
  /** Grabaciones de las sesiones */
  grabaciones: demo || import.meta.env.VITE_GRABACIONES !== 'false',
}
