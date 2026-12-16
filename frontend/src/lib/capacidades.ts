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
  /** HU-27 */
  buscadorColegiados: activa(import.meta.env.VITE_BUSCADOR_DNI),
  /** HU-30 */
  intentoAdicional: activa(import.meta.env.VITE_INTENTO_ADICIONAL),
  /** HU-25 */
  foro: activa(import.meta.env.VITE_FORO),
  /** HU-45 */
  trabajos: activa(import.meta.env.VITE_TRABAJOS),
  /** HU-31 */
  avisos: activa(import.meta.env.VITE_AVISOS),
  /** HU-21 */
  sedes: activa(import.meta.env.VITE_SEDES),
  /** HU-24 */
  cancelarSesion: activa(import.meta.env.VITE_CANCELAR_SESION),
  /** HU-38 */
  cursoPrevio: activa(import.meta.env.VITE_CURSO_PREVIO),
  /** HU-15 */
  categorias: activa(import.meta.env.VITE_CATEGORIAS),
  /** HU-33 */
  verificacion: activa(import.meta.env.VITE_VERIFICACION_PADRON),
  /** HU-48 */
  cupones: activa(import.meta.env.VITE_CUPONES),
  /** HU-46 */
  programas: activa(import.meta.env.VITE_PROGRAMAS),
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
