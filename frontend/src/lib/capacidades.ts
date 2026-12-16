/**
 * Historias cuyo contrato aún no implementa el backend (docs/esp/contratoSprint5Frontend.md).
 * Se ven con la simulación (MSW). Con la API real quedan ocultas, porque varios esquemas del
 * backend son estrictos y rechazan campos desconocidos; se activan con su variable al integrarlas.
 */
const demo = import.meta.env.VITE_USE_MOCKS === 'true'
const activa = (variable: unknown) => demo || variable === 'true'

export const capacidades = {
  /** HU-59 */
  datosAcademicos: activa(import.meta.env.VITE_DATOS_ACADEMICOS),
  /** HU-60 */
  plazoPago: activa(import.meta.env.VITE_PLAZO_PAGO),
  /** HU-61 */
  constanciasDni: activa(import.meta.env.VITE_CONSTANCIAS_DNI),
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
  asistenciaSesion: activa(import.meta.env.VITE_ASISTENCIA_SESION),
  /** Enlace de invitado a la sala virtual */
  invitadosSala: activa(import.meta.env.VITE_INVITADOS_SALA),
  /** Inscripción tardía por el instructor */
  inscripcionTardia: activa(import.meta.env.VITE_INSCRIPCION_TARDIA),
  /** «Inscripciones hasta» y aviso de inscripciones cerradas */
  cierreInscripciones: activa(import.meta.env.VITE_CIERRE_INSCRIPCIONES),
  /** Grabaciones de las sesiones */
  grabaciones: activa(import.meta.env.VITE_GRABACIONES),
}
