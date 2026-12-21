# Contrato que el frontend espera del backend: Figma del 14/12

Las pantallas funcionan con la simulación (MSW, `VITE_USE_MOCKS=true`). Con la API real quedan
ocultas, o se usa la pantalla anterior, hasta que el backend implemente cada bloque y se compile
el frontend con su variable. La referencia ejecutable es `frontend/src/mocks/` y los tipos están
en `frontend/src/servicios/`. Rutas bajo `/api`; errores `{ code, message, fields? }`.

| Bloque | Variable | Tipos |
| --- | --- | --- |
| Asistencia de la sesión, descargas, reportes y justificaciones | `VITE_ASISTENCIA_SESION` | `asistenciaSesion.ts` |
| Invitados a la sala virtual | `VITE_INVITADOS_SALA` | `invitados.ts` |
| Inscripción tardía (activa por defecto) | `VITE_INSCRIPCION_TARDIA` | `inscripcionTardia.ts` |
| Cierre de inscripciones (activo por defecto) | `VITE_CIERRE_INSCRIPCIONES` | `cursos.ts` |
| Grabaciones (activas por defecto) | `VITE_GRABACIONES` | `grabaciones.ts` |

## Asistencia de la sesión

HU-62 está integrada. Consulta el [contrato en la API](../API.md#hu-62--asistencia-de-la-sesión)
para los límites de carga, plazos, códigos de error y reglas del historial.
Las [descargas de HU-63](../API.md#hu-63--descargas-de-asistencia) están
disponibles en «Asistencia de la sesión» y en la ficha del curso. La API real
genera Excel y PDF. La simulación ofrece PDF e informa que Excel requiere
el servidor real.

| Método y ruta | Permiso | Cuerpo | Errores propios |
| --- | --- | --- | --- |
| `GET /clases/:id/asistencia/sesion` | `ADMIN`, instructor de la clase | — | — |
| `PUT /clases/:id/asistencia/modo` | Igual | `modo` automático o manual y `motivo?` | 409 `ASISTENCIA_BLOQUEADA` |
| `PATCH /clases/:id/asistencia/registros/:participanteId` | Igual | `estado, motivo, confirmarSinEvidencia?, tipoJustificacion?, sustento?: { archivo, contenidoBase64 }` | 409 `ASISTENCIA_BLOQUEADA`, 404 `NO_INSCRITO` |
| `PUT /clases/:id/asistencia/manual` | Igual | `registros: [{ participanteId, estado, motivo?, confirmarSinEvidencia?, tipoJustificacion?, sustento? }]` | 409 `REGISTRO_AUTOMATICO` |
| `GET …/registros/:participanteId/historial` | Igual | — | — |
| `GET …/registros/:participanteId/sustentos/:cambioId` | Igual | — | 404 `SIN_SUSTENTO` |
| `GET /clases/:id/asistencia/exportar/:formato` (`pdf`, `xlsx`) | Igual | — | 409 `SIN_REGISTROS` |
| `GET /cursos/:id/asistencia/planilla/:formato` | `ADMIN`, instructor del curso | — | 409 `SIN_REGISTROS` |
| `GET /admin/reportes/asistencia-sesiones?filtro=` (`TODAS`, `MANUAL`, `CORREGIDAS`) | `ADMIN` | — | — |
| `GET /cursos/:id/mi-asistencia/detalle` | `AGREMIADO` inscrito | — | 404 `NO_INSCRITO` |
| `GET, PUT /cursos/:id/requisitos/configuracion` | Como hoy | agrega `justificacionesMaximas` (0 a 20) | — |

Reglas que debe cumplir el servidor:

- El instructor corrige hasta 48 horas después del fin de la sesión; luego solo el administrador.
- Con constancias emitidas ya no se cambia la asistencia.
- El motivo es obligatorio al corregir en automático o fuera del plazo. El historial (autor, fecha, IP) no se edita ni se borra.
- El sustento es un PDF o imagen de hasta 5 MB.
- Las justificaciones dentro del tope del curso no cuentan en el porcentaje y no suman horas.
- Las descargas llevan el DNI enmascarado y marcan con `*` lo corregido o justificado.

## Invitados a la sala

| Método y ruta | Permiso | Cuerpo | Errores propios |
| --- | --- | --- | --- |
| `POST /reuniones/:id/invitaciones` → `{ codigo }` | Anfitrión | — | — |
| `PUT /reuniones/:id/sala-espera` | Anfitrión | `modo`: `INVITADOS` o `TODOS` | — |
| `GET /reuniones/:id` agrega `salaEspera` | Como hoy | — | — |
| `GET /publico/invitaciones/:codigo` | Público | — | 404 `INVITACION_NO_VALIDA` |
| `POST /publico/invitaciones/:codigo/credencial` | Público | `nombre`, `aceptaGrabacion` si corresponde | 404 `INVITACION_NO_VALIDA` |

- El enlace es para una sola persona y vence al finalizar la sesión.
- La credencial agrega `identificador`, que **debe empezar por `invitado-`**, y `politicas`.
  La sala de espera usa ese prefijo para permitir que el anfitrión lo admita.
- El invitado siempre espera; no registra asistencia ni recibe constancia.
- Con `INVITADOS`, el servidor de video debe dejar entrar directo a los inscritos.
- El límite compartido es de 60 solicitudes por IP y minuto. Ver [API](../API.md) y [preparación de Prosody](../reuniones.md).

## Inscripción tardía y cierre de inscripciones

| Método y ruta | Permiso | Cuerpo | Errores propios |
| --- | --- | --- | --- |
| `GET /cursos/:id/inscripcion-tardia?dni=` | `ADMIN`, instructor del curso | — | 404 `NO_ENCONTRADO` |
| `POST /cursos/:id/inscripcion-tardia` | Igual | `agremiadoId, motivo` | 409 `YA_INSCRITO`, `SIN_CUPOS`; 403 `NO_HABILITADO` |
| `POST /cursos/:id/inscripcion-tardia/justificaciones` | Igual | `agremiadoId, claseId, motivo` | 409 `SIN_FALTA`, `ASISTENCIA_BLOQUEADA` |
| `POST /cursos` y `PUT /cursos/:id` permiten `cierreInscripciones` | `ADMIN` | fecha y hora ISO o `null` | — |
| `GET /cursos/:id` agrega `cierreInscripciones` e `instructorContacto` | Como hoy | — | — |
| `POST /cursos/:id/inscribirme` | `AGREMIADO` | como hoy | 409 `INSCRIPCIONES_CERRADAS` |

- La [API real de HU-65](../API.md#hu-65--cierre-de-inscripciones-e-inscripción-tardía) permite guardar el cierre por separado. El detalle distingue el valor explícito `cierreConfigurado` del efectivo `cierreInscripciones` y devuelve `inscripcionesCerradas`.
- En pago previo se genera la orden del colegiado respetando HU-60.
- En la API real se pueden justificar las faltas anteriores al alta tardía desde la búsqueda por DNI.
- Sin fecha explícita se toma la primera sesión programada. Sin sesiones el plazo queda abierto.
- `instructorContacto` (`correo, celular`) solo se envía cuando las inscripciones cerraron.

## Grabaciones

HU-66 está integrada. El [contrato de la API](../API.md#hu-66--grabaciones-de-las-sesiones)
detalla el plazo, la autorización y la verificación de los proveedores.

| Método y ruta | Permiso | Cuerpo | Errores propios |
| --- | --- | --- | --- |
| `GET /cursos/:id/grabaciones` | Inscritos con acceso, instructor, `ADMIN` | — | 403 `NO_INSCRITO` |
| `PUT /cursos/:id/sesiones/:sesionId/grabacion` | Instructor asignado, `ADMIN` | `url` | 409 por plazo, 422 `ENLACE_NO_VALIDO`, 503 `YOUTUBE_NO_DISPONIBLE` |
| `DELETE /cursos/:id/sesiones/:sesionId/grabacion` | Igual | — | 409 por plazo |

- Solo se aceptan enlaces `https` de YouTube o Google Drive.
- Dejan de estar disponibles 3 meses después del cierre del curso.
- Ver una grabación no cuenta como asistencia.
- `GET /cursos/:id/grabaciones` devuelve `disponiblesHasta` (AAAA-MM-DD) en los cursos cerrados.

## Sprint 5 ajustado al diseño

Cambia o completa [contratoSubtareasSprint5.md](contratoSubtareasSprint5.md); las variables son las mismas.

| Historia | Método y ruta o campo | Detalle |
| --- | --- | --- |
| HU-21 | `Sede` agrega `direccion`, `referencia`, `sesionesFuturas` | `direccion` y `referencia` son opcionales al guardar |
| HU-21 | `GET /sedes/:id/sesiones-futuras` | `claseId, cursoId, curso, sesion, fecha, horaInicio` |
| HU-15 | `PUT /categorias/:id` | `nombre`; renombra también la categoría de sus cursos |
| HU-15 | `DELETE /categorias/:id?reemplazo=` | Mueve los cursos a la categoría de reemplazo |
| HU-48 | `Cupon` | `tipo` (`PORCENTAJE`, `MONTO`), `valor`, `usosTotales`, `usosDisponibles`; reemplaza `descuentoPorcentaje` |
| HU-48 | `POST, PUT /cupones` | `codigo, tipo, valor, usos, venceEl`; `usos` no puede ser menor que los ya gastados |
| HU-48 | `POST /pagos/:id/cupon` agrega `precioCentimos` | El total se calcula sobre la orden |
| HU-48 | `PUT /paquetes/:id`; `Paquete` agrega `activo` y el `costo` de cada curso | El colegiado solo ve los activos |
| HU-46 | `Programa` agrega `criterio` (`HORAS`, `TODOS`), `certificadosEmitidos`, `certificado` | `certificado`: `codigo, completadoEn` o `null` |
| HU-46 | `PUT /programas/:id`, `GET /programas/:id/avance` | Solo `ADMIN` |
| HU-33 | `POST /verificaciones/:id/reintentar` → `{ resuelta }` | Vuelve a consultar el padrón |
| HU-30 | `GET /cursos/:id/intentos-adicionales` | Incluye a todos los que rindieron; agrega `maximo` y `aprobado` |
| HU-45 | `GET /cursos/:id/trabajo` agrega `sinEntregar: [{ id, nombre }]` | Solo para quien califica |
| HU-45 | Tamaño del PDF | **10 MB** (antes 5 MB); el diseño lo marca «por confirmar» |
| HU-24 | `POST /clases/:id/cancelar` | `motivo` **obligatorio** en pantalla; la sesión y la clase del participante devuelven `motivoCancelacion` |

El código de verificación del certificado de un programa debe resolverse en `/verificar/:codigo`.

## Fuera del frontend

El diseño incluye además, y corresponde al backend: los correos de sesión cancelada o
reprogramada y el formato de los archivos PDF y Excel de asistencia.

## Pendiente de validar

- La demo no tiene servidor de video: el panel de invitados, «entras directo» y la admisión
  solo se pueden probar con la API real.
- La descarga en Excel tampoco está en la demo; responde con un aviso.
