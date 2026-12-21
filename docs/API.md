# Contrato de API que necesita el frontend

**Ruta base:** todas las rutas empiezan con `/api`. El JSON lleva los campos en español, como `nombre` o `fecha`. La definición completa de los tipos está en [`frontend/src/types/api.ts`](../frontend/src/types/api.ts). Las respuestas simuladas de referencia están en [`frontend/src/mocks/handlers.ts`](../frontend/src/mocks/handlers.ts).

## 1. Reglas generales

- **Autenticación:** el [cliente Axios](../frontend/src/lib/api.ts) añade `Authorization: Bearer <token>` si dispone de token. `GET /api/publico/cursos` no requiere token.
- **Identificadores:** van como **texto** (`"id": "12"`), no como número.
- **Fechas y horas:** `fecha` en formato `YYYY-MM-DD` y horas en `HH:mm`, en hora de Lima. Los momentos exactos van en ISO 8601, por ejemplo `2026-10-12T10:02:00-05:00`.
- **Formato único de error.** Todas las respuestas 4xx deben tener esta forma:

  ```json
  { "code": "CONFLICTO_HORARIO", "message": "Texto para mostrar al usuario", "fields": {}, "details": {} }
  ```

  El frontend muestra `message` tal como llega, así que debe estar en español y ser claro para el usuario. `fields` se usa solo en validaciones: lleva el error de cada campo, con el nombre del campo como clave.

## 2. Roles

Los roles del producto CPPP son administrador (`ADMIN`), instructor (`INSTRUCTOR`)
y agremiado (`AGREMIADO`). HU-35 convierte coordinadores a administradores sin conservar el rol anterior. El seed de desarrollo/pruebas crea los tres roles; en producción, solo el administrador. Las conversiones se realizan mediante HU-35.

- Sin sesión o con token inválido → **401** `NO_AUTENTICADO`.
- Con sesión pero rol incorrecto → **403** `SIN_PERMISO`. El backend debe validar el rol en **cada** ruta; ocultar botones en la interfaz no basta.

## 3. Rutas

| Método | Ruta | Quién | Respuesta OK | Errores |
|---|---|---|---|---|
| POST | `/auth/login` `{email, password}` | público | `200 { token, usuario: {id, nombre, email, rol, cargo} }` | 401 `CREDENCIALES_INVALIDAS` |
| POST | `/auth/logout` | autenticado | `204` | — |
| GET | `/instructores` | administrador | `200 [{id, nombre}]` | — |
| GET | `/clases` | administrador | `200 Clase[]` | 401 `NO_AUTENTICADO` |
| GET | `/clases/:id` | administrador e instructor (solo su clase) | `200 Clase` | 404 `CLASE_NO_EXISTE` |
| POST | `/clases` `ClaseEntrada` | administrador | `201 Clase` | 422 `VALIDACION` (con `fields`), 409 `CONFLICTO_HORARIO` (con `details.claseId`) |
| PUT | `/clases/:id` `ClaseEntrada` | administrador | `200 Clase` | igual que el anterior, más 404 |
| POST | `/clases/:id/reprogramar` `{fecha, horaInicio, horaFin}` | administrador o instructor asignado | `200 Clase` | 403, 404, 409 `CONFLICTO_HORARIO`, `CLASE_CANCELADA` o `CURSO_CERRADO`, 422 `VALIDACION` |
| POST | `/clases/:id/cancelar` `{motivo}` | administrador o instructor asignado | `200 Clase` con `estado: "CANCELADA"` y `motivoCancelacion` | 403, 404, 409 `CLASE_CANCELADA` o `CURSO_CERRADO`, 422 `VALIDACION` |
| GET | `/clases/:id/inscritos` | administrador | `200 [{id, nombre, email}]` | 404 |
| POST | `/clases/:id/inscritos` `{email}` | administrador | `201 Participante` | 422 `VALIDACION` (`fields.email`), 404 `PARTICIPANTE_NO_EXISTE`, 409 `YA_INSCRITO` (con `details.participanteId` y `details.inscritoEn`), 409 `CLASE_CANCELADA` |
| GET | `/clases/:id/asistencia` | administrador | `200 {inscritos, presentes, ausentes, registros: [{participante, estado: "PRESENTE"/"AUSENTE", horaRegistro}]}` | 404 |
| GET | `/instructor/clases` | instructor | `200 Clase[]` con sus clases en estado `PROGRAMADA` y `cursoId` si están vinculadas a un curso | 401 |
| GET | `/clases/:id/qr` | administrador o instructor de esa clase | `200 {token, expiraEn, servidorAhora, duracionSegundos}` | 403 `SIN_PERMISO` (clase ajena), 404, 409 `CLASE_CANCELADA` |
| GET | `/participante/clases` | participante | `200 ClaseParticipante[]`: solo las clases en las que está inscrito | 401, 403 |
| POST | `/asistencia/marcar` `{token, claseId?}` | participante | `201 {clase: {id, nombre}, horaRegistro}` | ver tabla de abajo |
| GET | `/health` | público | `200 {ok, api, database, redis}` (**ya existe** en el backend) | — |

**`Clase`:** `{ id, nombre, instructor: {id, nombre}, fecha, horaInicio, horaFin, lugar, inscritos (número), estado: "PROGRAMADA" | "CANCELADA" }`

**`ClaseEntrada`:** `{ nombre, instructorId, fecha, horaInicio, horaFin, lugar }`

**`ClaseParticipante`:** `{ id, nombre, instructor: {id, nombre}, fecha, horaInicio, horaFin, lugar, estado, miAsistencia }`. `miAsistencia` es la fecha-hora ISO de su registro, o `null`. **No** incluye datos de otros participantes.

### Errores de `POST /asistencia/marcar`

El frontend muestra un título y el `message` para cada código; el `message` debe decir qué hacer.

| Caso | Status | `code` |
|---|---|---|
| Token con firma inválida o formato incorrecto | 422 | `QR_INVALIDO` |
| Token vencido (más de 30 s) | 410 | `QR_EXPIRADO` |
| Se escaneó desde una clase (`claseId`) pero el token es de otra | 409 | `QR_OTRA_CLASE` |
| La clase está cancelada | 409 | `CLASE_CANCELADA` |
| El participante no está inscrito en la clase del token | 403 | `NO_INSCRITO` |
| Ya registró asistencia en esa clase | 409 | `ASISTENCIA_YA_REGISTRADA` |

Las pruebas en `frontend/src/mocks/asistencia.test.ts` (`npm test -w frontend`) describen estos casos y pueden servir de guía para las pruebas del backend.

## 4. Reglas de negocio

- **Conflicto de horario:** el mismo instructor no puede tener dos clases `PROGRAMADA` en la misma fecha con horarios que se crucen. Al editar, no se compara la clase consigo misma. El `message` debe nombrar la clase en conflicto con su fecha y hora.
- **Hora de fin:** debe ser mayor que la de inicio. Si no, se responde 422 con el error en `fields.horaFin`.
- **QR rotativo:** cada QR vale 30 segundos. Se firma en el servidor con `QR_SECRET` (HMAC o JWT), va ligado al id de la clase, no contiene datos personales y no debe poder reutilizarse cuando vence. `servidorAhora` es obligatorio porque el frontend lo usa para corregir la diferencia con el reloj del equipo.
- **Contenido del QR:** el frontend dibuja la URL `<frontend>/asistencia/marcar?token=<token>`. Así el participante puede escanearlo con la cámara normal del celular o con el escáner de la aplicación.
- **Anti-duplicado:** la asistencia debe ser única por (clase, participante) con una restricción `UNIQUE` en la base de datos.
- **Clase cancelada:** no acepta inscripciones (409 `CLASE_CANCELADA`) ni genera QR.
- **Sesión expirada:** responder 401 en cualquier ruta protegida hace que el frontend cierre la sesión.

### HU-24 · Cambios de sesión

El administrador y el instructor asignado pueden gestionar la sesión desde el curso o desde sus clases. La edición completa por `PUT` sigue reservada al administrador.

- Reprogramar acepta únicamente `fecha` en formato `YYYY-MM-DD`, `horaInicio` y `horaFin` en formato `HH:mm` de Lima. La fecha debe ser posterior al corte configurado. Los horarios contiguos se permiten. La operación conserva el identificador, las inscripciones y la asistencia. Repetir el mismo horario devuelve la sesión sin duplicar el aviso.
- Cancelar exige un motivo de 1 a 500 caracteres tras recortar espacios. Para clientes anteriores se conserva la petición sin cuerpo del administrador en clases sin curso. Las cancelaciones históricas pueden carecer de motivo.
- La sesión cancelada sale de la agenda. El inscrito conserva la consulta del motivo en `GET /participante/clases`. Emitir el QR, iniciar la sala u obtener una credencial de ingreso devuelve 409 `CLASE_CANCELADA`. Las salas finalizadas conservan su historial.
- Cada cambio efectivo encola un correo `CAMBIO_SESION` por agremiado activo inscrito, con acceso vigente cuando hay curso. Incluye el motivo de cancelación o el horario anterior y el nuevo. Los avisos de clases independientes admiten `cursoId: null` y enlazan a Mis clases. El envío depende del procesamiento de la cola de HU-29 y de la configuración SMTP.

Aplicar la migración `0054-cambiosSesion.sql` antes de desplegar la API. Ver [especificación HU-24](esp/sprints/programacion/hu-24/SPEC.md).

## 5. Diferencias con el backend actual

1. El login y `/auth/me` ya incluyen `usuario` con id texto, `nombre`, `rol` en mayúsculas y `cargo`. Se conserva `user` por compatibilidad. El login devuelve 401 `CREDENCIALES_INVALIDAS` para credenciales incorrectas.
2. Las validaciones Zod devuelven 422 `VALIDACION` con mensajes en español y `fields`. JSON inválido, rutas inexistentes y fallos internos mantienen el formato `{code, message}`. Los detalles internos se registran en el servidor, sin enviarlos al navegador.
3. `/auth/logout` ya existe y devuelve 204 con un token válido. El cliente elimina su sesión; el backend no revoca JWT emitidos. **Todas las rutas de la tabla están implementadas** en el backend: clases e inscritos (HU-04, HU-06), QR rotativo (HU-07, ver [QR](esp/qr.md)), `POST /asistencia/marcar`, `GET /clases/:id/asistencia` y `/participante/clases` (HU-08, HU-09, ver [asistencia](esp/asistencia.md)). La interfaz funciona completa con `VITE_USE_MOCKS=false`.
4. El esquema está versionado en `backend/migraciones/`. HU-35 retira `organizations` y `organization_id` mediante migraciones nuevas y conserva los identificadores y relaciones de negocio. Los roles son administrador, instructor y agremiado. La asistencia conserva la hora de Lima y los bloqueos de clase. Ver [adaptación de roles](esp/rolesCppp.md).
5. La autorización por rol está en el servidor (T-04, ver [permisos](esp/permisos.md)): la matriz `backend/src/plugins/permisos.ts` declara el acceso de cada ruta de la tabla anterior y un hook aplica el guard a todas (401 `NO_AUTENTICADO`, 403 `SIN_PERMISO`). Las rutas aún no implementadas ya validan el rol y responden 501 `NO_IMPLEMENTADO`. Una ruta nueva sin entrada en la matriz impide arrancar el servidor. Un usuario con `active = false` recibe 403 `USUARIO_INACTIVO` al entrar y 401 con un token anterior.

La entrada del administrador está cubierta por las [pruebas reales de Playwright](e2e.md).

## 6. Pendientes por definir juntos

- **Participantes:** según el documento del Sprint 1 inician sesión y se crean por seed. ¿Confirmamos?
- **Política de solapamiento:** el frontend y la simulación aceptan que una clase empiece justo cuando termina otra. Confirmar en el Planning.
- **HTTPS para la demo:** la cámara del celular solo funciona con https. Hay que definir cómo exponer el frontend en la demo.
- **El token del login:** ¿lo dejamos en el encabezado `Authorization` o lo pasamos a una cookie `httpOnly`, que es más segura?

## Cursos y materiales (HU-13)

Contrato, permisos, cuerpos de creación, descarga de PDF, programación de sesiones
presenciales y cálculo del 80 % de asistencia en [cursos](esp/cursos.md).
Los tipos del cliente están en `frontend/src/servicios/cursos.ts`.

## Historial del colegiado (HU-18)

Datos mínimos, cálculo de asistencia y descargas protegidas en [historial](esp/historial.md).

## Catálogo paginado e inscripción básica (HU-14)

Filtros, metadatos, cupos disponibles e inscripción protegida en [catálogo](esp/catalogo.md).
La ruta anterior de lista se conserva; la interfaz consulta `/catalogo/cursos/pagina`.

## Alcance del contrato de Figma

El [diseño inicial](esp/pantallas-figma.md) sirve de referencia histórica.
La API incluye [registro](../backend/src/controllers/auth/authController.ts),
[inscripción y programación de sesiones](../backend/src/controllers/cursos/cursosController.ts),
[cierre, verificación, anulación y corrección](../backend/src/controllers/certificados/certificadosController.ts).
La inscripción depende del padrón y de la modalidad de cobro. Un curso con
cobro por certificado permite acceder antes de pagar la constancia.

`PUT /api/cursos/:id` modifica el cierre de inscripciones. La edición general
y la eliminación de materiales del diseño no están cubiertas por esa operación.
Contrasta las [opciones de interfaz](frontend.md#33-variables-de-entorno) con
los controladores registrados antes de ofrecerlas en un entorno real.

## Base CPPP: catálogo público y sesiones

### HU-15 · Clasificación de cursos

`GET /api/publico/cursos` y `GET /api/catalogo/cursos/pagina` admiten
`buscar`, `modalidad` (`PRESENCIAL`, `VIRTUAL`, `HIBRIDA`, `GRABADO`),
`categoria`, `etiqueta`, `cobro` (`PREVIO`, `CERTIFICADO`, `GRATUITO`),
`pagina` (1–100000) y `tamanoPagina` (1–50, por defecto 6). Los filtros se
combinan. Ambas rutas devuelven
`{ items, total, pagina, tamanoPagina, totalPaginas, categorias, etiquetas }`.
Las opciones de clasificación se calculan antes de filtrar. Cada curso incluye
la categoría y las etiquetas manuales, opcionales en la ficha pública si
están vacías. `etiqueta=Gratuito` selecciona los cursos de costo cero.
La ruta pública no requiere sesión y solo lista publicaciones vigentes o
sin fecha final. Omite materiales, módulos, inscritos e identificadores de personas.

| Operación exclusiva de ADMIN | Datos y respuesta |
|---|---|
| `GET /api/admin/catalogo` | `200 { categorias, etiquetas }` con opciones manuales, incluidas las que aún no tienen cursos |
| `POST /api/admin/catalogo/categorias` o `POST /api/admin/catalogo/etiquetas` | `{ nombre }` de 1 a 80 caracteres. Devuelve 201, 409 por nombre repetido sin distinguir mayúsculas o 422 por etiqueta reservada «Gratuito» |
| `PUT /api/admin/cursos/:id/clasificacion` | Reemplaza `{ categoria, etiquetas }` por nombre en una transacción. Devuelve el curso, 404 si no existe, 409 si está cerrado o 422 por clasificación inválida. Usar `[]` para quitar las etiquetas |
| `DELETE /api/admin/catalogo/categorias?nombre=Arte` | 204 si se eliminó, 404 si no existe o 409 `CATEGORIA_EN_USO` hasta reasignar borradores y publicados. Se conserva el historial de los cerrados |

`POST /api/cursos` acepta `etiquetas` como lista de nombres distintos. Al enviarla
se validan la categoría y las etiquetas registradas. Si se omite, se conserva el
alta anterior con categoría libre y valor predeterminado `General`.

HU-56 ofrece `GET /api/publico/cursos/vigentes`, con datos limitados a las tarjetas
para la web del CPPP, paginación y enlaces absolutos. La consulta entre orígenes
usa `webCpppOrigen` y se realiza sin credenciales. Consulta la
[guía de integración y ejemplo HTML](esp/cursosWebCppp.md).

`POST /api/auth/logout` invalida el token utilizado hasta su expiración. Los
siguientes accesos protegidos con ese token devuelven 401. Otros tokens del mismo
usuario continúan válidos. Cinco fallos de login en 15 minutos bloquean otros
15 minutos: `423 ACCESO_BLOQUEADO` y cabecera `Retry-After`. El quinto fallo ya
responde 423. Un login correcto posterior al bloqueo limpia los fallos.
El límite autenticado por usuario es configurable mediante `limitePeticiones`
(por defecto 300/minuto): `429 LIMITE_PETICIONES` con `Retry-After`.

El contrato usa `AGREMIADO` y se presenta como **Agremiado**.
HU-35 retira el rol coordinador; sus cuentas pasan a administrador.
Consultar [la matriz CPPP](enfoqueCppp.md) para distinguir API real y simulaciones.


## HU-50: registro con DNI

`POST /api/auth/registro` crea un agremiado y devuelve `201` con el mismo contrato
de sesión que el login. DNI/correo duplicados devuelven `409 CUENTA_YA_REGISTRADA`;
los errores por campo usan `422 VALIDACION`. Consulta [el contrato completo](esp/registro.md).


## HU-59 · Datos académicos

La migración `0064-datosAcademicos.sql` agrega un bloque opcional a las cuentas existentes.
Los formularios de alta local y con Google lo exigen. Para mantener la compatibilidad,
la API admite altas anteriores que omiten el bloque entero. Si se envía algún campo,
se aplican las mismas reglas que al editar la formación.

| Campo | Regla |
| --- | --- |
| `gradoAcademico` | `BACHILLER`, `LICENCIATURA`, `MAESTRIA` o `DOCTORADO` |
| `especialidad` | Texto de 1 a 100 caracteres tras quitar espacios exteriores |
| `tieneTitulo` | Booleano |
| `numeroTitulo` | Texto de 1 a 30 caracteres cuando hay título. Omitir si `tieneTitulo` es falso. Se conservan los ceros iniciales |

- `POST /api/auth/registro` y `POST /api/auth/google/registrar` guardan la formación
  en la transacción del alta. El contrato de sesión se mantiene.
- `GET /api/perfil` y `PATCH /api/perfil` incluyen la formación del agremiado cuando
  está registrada. `PATCH /api/perfil/academico` sustituye el bloque del titular,
  borra el número anterior al indicar que ya no tiene título y devuelve el perfil
  actualizado. Requiere `AGREMIADO`. Las entradas inválidas devuelven `422 VALIDACION` con `fields`.
- `GET /api/cursos/:id/inscritos` devuelve `{ curso: { id, titulo }, inscritos }`
  al administrador o al instructor asignado. Excluye inscripciones canceladas y
  reservas vencidas. Cada fila contiene `id`, `nombre`, `gradoAcademico`, `especialidad`
  y `pago`. El [contrato de inscritos](esp/contratoSprint5Frontend.md#hu-59--datos-académicos-scrum-267)
  describe los estados de pago y la configuración para servidores anteriores.
- La lista de inscritos de clase y las filas del reporte de curso para administración
  incluyen grado y especialidad. Las listas usan `null` si faltan los datos y omiten
  tanto `tieneTitulo` como `numeroTitulo`.

## HU-41 · Iniciar sesión con Google

El navegador usa el origen del frontend y el proxy de `/api`.
Los POST de Google exigen el `Origin` de GestionCapa. Las respuestas usan
`Cache-Control: no-store` y `Referrer-Policy: no-referrer`.

| Método y ruta (prefijo `/api/auth/google`) | Datos | Resultado |
| --- | --- | --- |
| `GET /estado` | — | `{ habilitado }` y, cuando procede, cookie de navegador. |
| `POST /iniciar` | `{ curso? }` | `{ intento, url }` y cookie de navegador. `curso` acepta un identificador o `null`. |
| `GET /callback` | Consulta de Google con `state` y `code` o `error`. | 303 a `/login/google`. Un retorno vencido lleva solo el indicador `resultado=vencido`. |
| `POST /continuar` | `{ intento }` | Estado del flujo o sesión de GestionCapa. |
| `POST /vincular` | `{ intento, password }` | Vínculo tras confirmar la contraseña local y sesión HU-02. |
| `POST /enviar-codigo` | `{ intento }` | 204 cuando se confirma el envío del código. |
| `POST /verificar-correo` | `{ intento, codigo }` | Siguiente paso después de confirmar el buzón externo. |
| `POST /registrar` | `intento`, DNI, nombres, apellidos, celular, consentimiento HU-57 y formación HU-59 | Alta y sesión de agremiado. El correo lo fija el servidor. |
| `POST /cancelar` | `{ intento }` | 204 si se cancela o ya no está disponible. 409 si la confirmación de cuenta ya está en curso. |

- Las respuestas de continuación indican `paso` y `curso`. Los pasos son
  `pendiente` mientras se procesa el retorno, `verificarCorreo` con
  `codigoEnviado`, `vincular` o `registro` con el correo, y `sesion`
  con la respuesta habitual `LoginRespuesta`.
- Google permite entrar a agremiados activos. El guard verifica el rol
  actual y el vínculo usa emisor y sujeto. Para una cuenta existente sin
  vínculo, la coincidencia de correo exige confirmar la contraseña local.
  Si el correo es de terceros, primero se verifica el control del buzón.
- El código vale cinco minutos y admite cinco comprobaciones. Reenviar
  invalida el código anterior. También hay límites por destinatario e IP.
  Cuenta, vínculo y auditoría usan una transacción. Cancelación y confirmación
  compiten en Redis antes de la escritura.
- `POST /api/auth/logout` verifica el JWT local firmado y vigente, revoca
  ese token y devuelve 204. La operación admite una credencial de un usuario
  cuyo estado o rol cambió. Si falla Redis, responde
  `503 REVOCACION_NO_CONFIRMADA`.
- Configuración del proxy, cliente web y retorno de publicación en el
  [plan de HU-41](esp/sprints/acceso/hu-41/plan.md).

## HU-16: inscripción en línea

`POST /api/cursos/:id/inscribirme` conserva `201` para una nueva inscripción y
`200` para la repetida. El estado persistido es `EN_CURSO` para nuevas gratuitas
y `PENDIENTE_PAGO` para nuevas con costo; `TERMINADO` se conserva en las históricas.
El detalle incluye `estadoInscripcion` y el historial `pagoPendiente`.
Véase [HU-16](esp/inscripcionCurso.md) para cupos, concurrencia y compatibilidad.

## HU-33 · Habilitación al inscribirse

El servidor obtiene el DNI de la cuenta autenticada en cada alta nueva.
El cuerpo de `POST /api/cursos/:id/inscribirme` sigue aceptando solo
`versionCobro` y `tipoPrecio` según la oferta. Se conservan las inscripciones
anteriores y los reintentos de reservas ya creadas.

| Comprobación | Respuesta |
| --- | --- |
| Habilitado y vinculado al titular | Continúa el alta habitual de HU-16 y HU-43. |
| Inhabilitado o ausente con externos desactivados | `403 AFILIACION_INHABILITADA`. Mensaje idéntico en ambos casos, «No pudimos completar tu inscripción. Acude al CPPP.» |
| Ausente con externos autorizados | El detalle ofrece la tarifa general. El titular debe confirmarla. |
| Cuenta sin DNI o sin vínculo verificado con una fila habilitada | `403 DNI_REQUERIDO` o `403 AFILIACION_NO_VERIFICADA`. |
| Padrón sin vigencia, vacío o consulta agotada | `202` con `estado: "PENDIENTE_VERIFICACION"`, `yaInscrito: false`, `intentoId`, `pagoId` y `venceEn` nulos. Repetir la solicitud pendiente no la duplica. |

El detalle privado `GET /api/cursos/:id` expone al titular `estadoRevision`
si corresponde. Con `PENDIENTE` el curso sigue sin acceso ni cupo reservado.
`RECHAZADA` indica acudir al CPPP y `RECONFIRMAR` requiere revisar la oferta.
Al completarse la revisión se vuelve al estado habitual de inscripción.

| Ruta exclusiva de ADMIN | Respuesta privada |
| --- | --- |
| `GET /api/admin/cursos/:id/verificaciones?desde=123` | `200` con `items` de hasta 20 solicitudes pendientes por orden de llegada. Cada una contiene `id`, `nombre` y `fecha`. Omitir `desde` al empezar y usar `siguiente` hasta recibir `null`. |
| `POST /api/admin/cursos/:id/verificaciones/:solicitudId` | Vuelve a comprobar las condiciones y el padrón. Devuelve `200` con `estado` igual a `PENDIENTE`, `RECHAZADA`, `RECONFIRMAR` o `COMPLETADA`. Una solicitud ajena al curso o ya resuelta devuelve `409 SOLICITUD_NO_PENDIENTE`. |

Ver [operación de HU-33](esp/inscripcionCurso.md#hu-33--verificación-del-padrón).

## HU-27 · Búsqueda de colegiados

En **Usuarios**, el administrador busca cuentas con `GET /api/usuarios`.
Los instructores y agremiados reciben 403 `SIN_PERMISO`.
La respuesta lleva `Cache-Control: private, no-store`.

| Parámetro | Comportamiento |
| --- | --- |
| `buscar` | Hasta 180 caracteres. Coincidencia parcial en nombre o correo sin distinguir mayúsculas. El DNI se compara como texto con los ocho dígitos, incluidos los ceros iniciales. |
| `rol` | Opcional. Admite `agremiado`, `instructor` o `admin`. Si se omite se conservan todos los roles. |
| `pagina` | Desde 1. La primera es la predeterminada. |
| `tamanoPagina` | Entre 1 y 50, con 20 por defecto. |

La respuesta contiene `{ items, total, pagina, tamanoPagina }`. El total incluye
solo las cuentas que coinciden con los filtros. Sin coincidencias se devuelve
200 con `items: []` y `total: 0`. La lista se ordena por nombre e identificador.

Cada elemento contiene `id`, `nombre`, `email`, `rol`, `activo`, `dniParcial` y
`habilitacion`. El listado sustituye el DNI íntegro por `dniParcial` con formato
`•••• 1234` o `null`. En la edición se omite `dni` para conservar el documento registrado.

La habilitación es independiente de la activación de la cuenta. Se obtiene del
padrón de HU-33 sin registrar una solicitud de inscripción.

| Habilitación | Significado |
| --- | --- |
| `HABILITADO` | DNI habilitado y vinculado a esta cuenta. |
| `INHABILITADO` | El padrón vigente indica que el DNI está inhabilitado. |
| `SIN_VINCULO` | Falta verificar que la cuenta sea del titular habilitado. |
| `NO_ENCONTRADO` | El DNI no figura en el padrón vigente. |
| `SIN_DNI` | La cuenta no tiene DNI registrado. |
| `NO_DISPONIBLE` | El padrón está vacío, ausente o fuera de vigencia. |

Ver [especificación y criterios de HU-27](esp/sprints/acceso/hu-27/SPEC.md).

## HU-35 · Usuarios y roles del CPPP

Los roles de sesión son `ADMIN`, `INSTRUCTOR` y `AGREMIADO`. En la gestión
de usuarios se usan `admin`, `instructor` y `agremiado`.

`POST /usuarios` crea una cuenta con `{ nombre, email, rol, activo, password,
motivo }`; `PUT /usuarios/:id` actualiza los mismos campos sin `password`. El rol
se envía en minúsculas. Ambos requieren motivo y registran actor y fecha en
`auditoriaRoles`; la clave inicial requiere ocho caracteres y bcrypt. Devuelven
409 por correo duplicado; editar la propia cuenta no permite quitarse el rol
administrativo ni desactivarla. Agremiados e instructores reciben 403.

La lista de asistencia de sesión admite al administrador y al instructor
asignado. El instructor ajeno recibe 403, incluso en sesiones sin curso.

### HU-20 · Constancias

La emisión de constancias presenciales gratuitas, el PDF privado y la verificación
pública tienen backend persistente. Véase [HU-20](esp/certificados.md).
La consulta pública del código excluye DNI, nota y motivos. El documento completo
y el archivo exigen titular o administrador de su organización.

### HU-61 · Consulta pública de constancias por DNI

`POST /api/publico/constancias/consulta` recibe un cuerpo JSON con `dni`
(cadena de ocho dígitos, conserva ceros iniciales) y `primerApellido`
(de 1 a 60 caracteres). No requiere sesión. Enviar los datos solo en el
cuerpo. La respuesta lleva `Cache-Control: no-store`.

El servidor compara el primer apellido completo sin distinguir mayúsculas,
tildes ni espacios repetidos. Agrupa las partículas habituales como «de la» y
«del». Si la cuenta carece del campo de apellidos, usa la penúltima parte
del nombre completo o la última cuando solo hay dos partes. Esta convención
puede fallar con nombres antiguos ambiguos. Sigue disponible la consulta por código.

Con coincidencia, devuelve `nombre`, `dniEnmascarado` (solo cuatro dígitos
visibles) y las `constancias` de cursos emitidas, de la más reciente a la
más antigua. Cada fila contiene `codigo`, `curso`, `horasLectivas`, `emitidoEn`
y `estado`. Se conservan los datos de emisión o, para documentos históricos
sin instantánea, los del curso. El detalle usa `GET /api/certificados/:codigo`
y conserva los estados `VALIDO`, `ANULADO` y `REEMPLAZADO`.

| HTTP | Resultado |
|---|---|
| 404 | `CONSTANCIAS_NO_ENCONTRADAS` para DNI desconocido, apellido incorrecto o ausencia de constancias. |
| 422 | `VALIDACION` con los campos incorrectos. |
| 429 | `DEMASIADAS_CONSULTAS` con `Retry-After` en segundos. Redis limita a cinco peticiones por IP en 60 segundos desde la primera, incluidos aciertos y errores. El límite es independiente de la consulta por código. |

Ver [ejemplo de petición y respuesta](esp/contratoSprint5Frontend.md#hu-61--constancias-por-dni-scrum-279).

### HU-34 · Horas acumuladas

El historial devuelve `horasAcumuladas: { total, porAnio: [{ anio, horas }] }` y
`horasLectivas` por certificado. Solo suman los válidos, usando la instantánea del
documento (o las horas del curso para certificados históricos sin instantánea).
El año de emisión corresponde a `America/Lima`. El filtro anual se aplica en la
interfaz; el PDF contiene el total y todos los años. Ver [HU-34](esp/horasAcumuladas.md).

# HU-65 — Cierre de inscripciones e inscripción tardía

Aplicar la migración `0066-inscripcionTardia.sql`. En la interfaz se usa la hora
de Lima. La API recibe una fecha y hora ISO con zona o `null`. El instante de
cierre ya queda fuera de plazo. Si falta la fecha explícita se toma el inicio
de la primera sesión programada, incluso tras reprogramar o cancelar sesiones.
Sin fecha ni sesiones se admite la inscripción directa.

| Ruta | Acceso y contrato |
| --- | --- |
| `POST /api/cursos` | ADMIN puede incluir `cierreInscripciones` al crear el curso. |
| `PUT /api/cursos/:id` | ADMIN envía solo `{ cierreInscripciones }` en borrador o publicado. Con `null` vuelve al cierre automático. Devuelve el detalle. |
| `GET /api/cursos/:id` | El detalle privado incluye `cierreConfigurado`, `cierreInscripciones` efectivo e `inscripcionesCerradas`. Desde el cierre incluye `instructorContacto` con `correo` y `celular`. |
| `POST /api/cursos/:id/inscribirme` | Una nueva alta fuera de plazo devuelve 409 `INSCRIPCIONES_CERRADAS`. Se conserva la consulta idempotente del alta vigente. |
| `GET /api/cursos/:id/inscripcion-tardia?dni=12345678` | DNI exacto de ocho dígitos. Devuelve `id`, `nombre`, `dniParcial`, `habilitado`, `inscrito` y `faltasAnteriores`. |
| `POST /api/cursos/:id/inscripcion-tardia` | Recibe `{ agremiadoId, motivo }`. Devuelve 201 con `estado` igual a `EN_CURSO` o `PENDIENTE_PAGO`. |
| `POST /api/cursos/:id/inscripcion-tardia/justificaciones` | Recibe `{ agremiadoId, claseId, motivo }` y devuelve 201 con `estado` igual a `JUSTIFICADA`. |

Solo el instructor asignado y ADMIN acceden a las rutas de inscripción tardía.
La búsqueda y el alta requieren un curso publicado con inscripciones cerradas.
Los identificadores son cadenas de dígitos. El motivo debe tener entre 1 y
500 caracteres tras quitar espacios exteriores. La transacción registra el intento,
autor, fecha, motivo y sobrecupo en `inscripcionesTardias`. Solo ADMIN puede
superar el aforo. Se comprueban padrón y vínculo, curso previo, convocatoria y
reglas de cobro. Si venció el plazo de pago se debe reabrir por HU-60. En pago
previo la orden pertenece al colegiado y el correo se encola al confirmar su pago.

Las sesiones anteriores al alta sin asistencia cuentan como faltas. El instructor
puede justificarlas hasta 48 horas después del fin de la sesión. Después solo
puede hacerlo ADMIN. La evaluación del curso bloquea los cambios. Se registran
autor, fecha, IP y motivo. El campo opcional `justificacionesMaximas` de
`PUT /api/cursos/:id/requisitos/configuracion` admite de 0 a 20, con valor inicial 1.
Solo las primeras faltas justificadas en orden de sesión hasta ese tope se
excluyen del denominador. Ninguna agrega horas ni presencias.

# HU-53 — Cobro de cursos

La creación y las respuestas comerciales añaden `modalidadCobro`
(`PREVIO`/`CERTIFICADO`/`GRATUITO`), `plazoPagoMinutos` y `versionCobro`.
PREVIO requiere importe positivo y plazo entero de 1–525600 minutos; CERTIFICADO
importe positivo y plazo nulo; GRATUITO importe cero y plazo nulo. Moneda PEN.

`PATCH /api/cursos/:id/cobro` (ADMIN) recibe esos campos y la versión leída.
Devuelve el curso persistido; 409 si cambió la versión o el curso está cerrado.
`POST /api/cursos/:id/inscribirme` requiere `{versionCobro}` para ofertas pagadas;
si falta o cambió, 409 `COBRO_MODIFICADO`. La respuesta conserva sus estados y
añade `intentoId`, `pagoId` y `venceEn`. Un reintento existente conserva su plazo.
El detalle privado aporta `miInscripcion` (condiciones aceptadas, obligación y
entrega) y `accesoContenido`; sin derecho vigente devuelve módulos vacíos y
rechaza el acceso directo al PDF. Los datos de inscripción/pago no salen en el
catálogo público. CANCELADA indica la reserva vencida, no una deuda pagada.

## HU-60 — Plazo de pago y reapertura

Tras aplicar `0065-plazoPago.sql`, `POST /api/cursos` admite `limitePago` opcional
(ISO 8601 futuro con zona, p. ej. `2032-01-14T23:30:00-05:00`) para pago `PREVIO`
con sesiones. Los grabados admiten nuevas reservas en cualquier momento mientras
estén publicados y disponibles. Cada reserva conserva su plazo individual.
La lista y el detalle devuelven `plazoPago` nulo si no hay cierre general, o
`{ limite, cerrado, cupoLiberado }`. Solo el detalle personal indica si se perdió el cupo.

| Ruta de ADMIN | Cuerpo | Efecto |
| --- | --- | --- |
| `PUT /api/cursos/:id/plazo-pago` | `{ limite }` | Fija una fecha futura o quita el límite con `null` mientras el pago esté abierto. |
| `POST /api/cursos/:id/reabrir-pago` | `{ limite, cuposAdicionales }` | Reabre un pago cerrado con fecha futura y agrega de 0 a 1000 cupos en una sola transacción. |

Ambas rutas devuelven el curso actualizado. Un plazo inválido devuelve 422.
Una inscripción nueva con pago cerrado devuelve 409 `PAGO_CERRADO`. Reabrir dos
veces devuelve 409 `PAGO_NO_CERRADO` en la segunda solicitud. Ver el
[contrato completo](esp/contratoSprint5Frontend.md#hu-60--fecha-límite-de-pago-scrum-270).

La reserva vence al llegar el primero de los dos plazos. Editar el cierre recalcula
las órdenes vigentes, con el vencimiento más próximo de todos los cursos de un paquete.
La reserva impaga libera el cupo. Tras reabrir, el docente vuelve a inscribirse y
recibe otra orden. Una transferencia declarada antes del vencimiento conserva el
cupo durante la revisión. Al aprobarla se habilita el acceso y se encola una sola
confirmación de inscripción, incluso si la revisión terminó después del cierre.
Los pagos tardíos siguen el flujo de conciliación.

## Operaciones de pago

| Método/ruta | Actor | Cuerpo/resultado |
| --- | --- | --- |
| GET /api/pagos/:id | Propietario o ADMIN | Obligación en céntimos, contexto privado, operaciones, incidencias, medios y opciones en línea |
| POST /api/pagos/:id/intentos | Propietario AGREMIADO | `{medio,clave:UUID,instrumento,cotizacion}` para nuevas altas. Sesión opaca del proveedor solo al iniciador |
| POST /api/pagos/:id/intentos/:operacionId/sesion | Propietario AGREMIADO | Recupera la sesión original vigente cuando el medio sigue activo, con `{operacionId,estado,sesion?}` |
| GET /api/pagos/:id/comprobante | Propietario o ADMIN | PDF del cobro registrado, o 409 si la obligación sigue pendiente o requiere revisión |
| POST /api/pagos/:id/efectivo | ADMIN activo | `{referencia:string,importeCentimos:number,fechaRecepcion:"YYYY-MM-DD"}`; importe recibido igual al completo de la orden, fecha no futura y recepción auditada |
| POST /api/pagos/:id/conciliar | ADMIN | `{operacionId:UUID,referencia?:string}` de esta obligación; verifica al proveedor y no crea cargos |
| POST /api/pagos/notificaciones/:proveedor | Público con prueba del proveedor | Izipay: payloadHttp original y signature; Culqi: referencia de evento/cargo que el backend consulta autenticado |

Repetir la misma clave exige misma carga; otra carga o una operación activa devuelve
409. Una repetición Izipay puede recuperar exactamente la sesión original vigente,
cifrada, mientras la obligación siga exigible. Una operación incierta no habilita
otro cobro. `CONCILIACION` significa evidencia conservada sin confirmación aplicable.
401 sin sesión, 403 por propiedad/rol, 404 inexistente, 422 validación/firma/correlación,
409 conflicto y 503 proveedor no configurado/incierto. Los webhooks tienen límite
de 256 KiB y 120 solicitudes/minuto/IP/proveedor; solicitudes internas de pago 4 KiB.
Las respuestas privadas de pago no se almacenan en caché.

El cierre distingue `{emitidos,retenidos}`. La entrega RETENIDA no dispone de código
ni PDF válido. El historial separa inscripción, `estadoFinanciero`, `estadoEntrega`
y `pagoId`; el pago de constancia no convierte la inscripción en pendiente.
`intentosAnteriores` conserva condiciones, estado y referencia de pago de las
inscripciones anteriores del mismo propietario, también después de reinscribirse.
Más detalles, migración, límites y evidencia: [Cobro de cursos](esp/cobroCursos.md).

## T-25 — Izipay y transferencias bancarias

Para nuevos intentos, `POST /api/pagos/:id/intentos` recibe el proveedor ofrecido
por la cotización. Izipay es la primera integración habilitable.
`CULQI` devuelve 503 `PASARELA_NO_SELECCIONADA`, también cuando sus credenciales
históricas están configuradas. Se conservan sus notificaciones y conciliación;
los clientes deben cambiar de pasarela explícitamente, sin reutilizar tokens Culqi.

`GET /api/pagos/:id` añade `transferencias`, `destinoTransferencia` y
`medios.transferencia`. El destino contiene `{id,banco,titular,cuenta,cci}` y se
conserva para esa obligación desde la primera oferta. Cambiar la configuración
afecta a nuevas obligaciones. Con el flag apagado no se ofrecen destinos nuevos;
uno previamente ofrecido sigue disponible para declarar un abono ya realizado.
La respuesta requiere propietario o ADMIN y usa `Cache-Control: private, no-store`.

| Método/ruta | Actor | Cuerpo y resultado |
| --- | --- | --- |
| POST /api/pagos/:id/transferencias | Propietario AGREMIADO activo | `{destinoId:UUID,clave:UUID,referencia:string,fechaOperacion:"YYYY-MM-DD",voucher:{tipo,contenidoBase64}}`. 201 `{operacionId,estado:"DECLARADO"}`; repetición exacta 200 |
| POST /api/pagos/:id/transferencias/:operacionId/revision | ADMIN activo | Confirmar: `{decision:"CONFIRMAR",referencia,fechaOperacion,importeCentimos,moneda:"PEN",verificado:true}`. Rechazar: `{decision:"RECHAZAR",motivo:string}`. 200 `{estado:"CONFIRMADO" o "RECHAZADO"}` |

La referencia tiene 3–100 caracteres alfanuméricos, espacio, punto, barra o guion;
se normaliza a mayúsculas y espacios simples. La fecha debe existir y no ser futura.
La clave exige la misma carga y el destino debe haberse ofrecido a esa obligación.
La declaración no inicia un cargo ni confirma dinero: guarda evidencia pendiente.
`DECLARADO` es exclusivo de TRANSFERENCIA y admite una declaración por revisar por
obligación. Mientras exista se bloquean nuevos cargos, efectivo y recuperación de
sesión Izipay; la conciliación de operaciones previamente iniciadas se conserva.

ADMIN contrasta el abono real con el destino persistido, el importe congelado,
moneda, referencia y fecha. No hay carga pública de archivos ni confirmación desde
webhooks para medios manuales. Se auditan declaración, decisión, actor y fecha.
La decisión terminal solo admite repetición exacta; cambiarla devuelve 409.
La referencia bancaria canónica se reserva desde la declaración, eliminando espacios,
puntos, barras y guiones. No puede reutilizarse entre obligaciones, aunque cambien
cuenta o fecha, se rechace el voucher o se elimine su archivo por retención.
El destino ajeno devuelve 422; operación ajena 404; permisos 401/403; discrepancias,
clave reutilizada o abono reutilizado 409. Declaración y reposición de voucher tienen
límite de cuerpo de 8 MiB; revisión y efectivo mantienen 4 KiB.

Se pueden conservar declaraciones tardías o de ingresos adicionales a un destino
ya ofrecido. Confirmar un pago tardío conserva la incidencia TARDIO sin recuperar
cupo; un ingreso adicional deja hecho e incidencia para conciliación sin aplicar
otra vez la deuda. No se automatizan devoluciones ni se aceptan pagos parciales.

## HU-54 — Cotización y resultado del pago en línea

`GET /api/pagos/:id` devuelve `opcionesEnLinea` con objetos
`{medio,nombre,instrumento,baseCentimos,comisionCentimos,totalCentimos,moneda,cotizacion}`.
Solo incluye combinaciones configuradas para una obligación pendiente exigible.
La cotización tiene vigencia de hasta cinco minutos. `POST /api/pagos/:id/intentos`
recibe su identificador opaco, junto con el medio, el instrumento
(`TARJETA` o `YAPE`) y la clave del intento.
Una cotización ausente, vencida o incompatible devuelve 409 `COTIZACION_CAMBIO`.
El consumidor refresca el pago y solicita una confirmación nueva. Este requisito
cambia el contrato de alta para clientes anteriores.

La primera solicitud aceptada devuelve `{operacionId,estado,sesion?}`.
`sesion` tiene `{medio,datos}` y la sesión Izipay conserva el alias `izipay` en la
respuesta por compatibilidad. Repetir exactamente la clave y la carga conserva el
intento aun si cambió la tarifa. Los intentos históricos se recuperan por la clave
original o por la ruta de sesión, cuando siguen abiertos y vigentes.

Un resultado autenticado puede dejar la operación `CONFIRMADO`, `RECHAZADO` o
`CANCELADO`. Los estados `INICIADO` e `INCIERTO` esperan verificación. El retorno
del checkout actualiza la lectura del pago. IPN y conciliación verifican y
aplican la operación en el servidor. El PDF y `comprobante` de la consulta
usan los importes del hecho registrado, con base, comisión y total. El envío
se consulta mediante `notificaciones`.

[Configuración, activación y reversión](esp/hu54Pagos.md)

## HU-32 — Vouchers privados y comprobantes por correo

Las nuevas transferencias exigen `voucher:{tipo:"image/jpeg"|"image/png"|"application/pdf",contenidoBase64:string}`.
Se valida base64 canónico, firma y tamaño máximo de 5 MiB, sin nombre ni ruta
del cliente. No se trata la firma como análisis antivirus. Declaración y archivo
se guardan en una transacción. Se mantienen las declaraciones históricas sin archivo.

| Método/ruta | Actor | Resultado |
| --- | --- | --- |
| GET /api/pagos/:id/transferencias/:operacionId/voucher | Propietario o ADMIN | Binario adjunto privado con MIME conocido, no-store, nosniff y CSP sandbox; 404 si no pertenece al pago, 410 al vencer/eliminarse |
| PUT /api/pagos/:id/transferencias/:operacionId/voucher | Propietario AGREMIADO activo | `{clave:UUID,version:number,voucher:{tipo,contenidoBase64}}`. 200 `{voucherId}`. Repone únicamente el último archivo vencido de un trámite DECLARADO; conserva operación, número e historial. 409 si no está disponible |

`GET /api/pagos/:id` añade a cada transferencia `voucher` (o null histórico):
`{id,version,tipo,tamano,hash,eliminarEn,eliminadoEn,disponible}`. No incluye binario.
También aporta `notificaciones:[{id,tipo,estado,intentos,enviadoEn,ultimoError}]`;
tipos COMPROBANTE/RECHAZO, estados PENDIENTE/ENVIANDO/ENVIADO. No expone destinatarios,
contenido del correo ni credenciales. Las pantallas siguen consultando el correo
pendiente incluso después de confirmar el dinero.

La aprobación exige archivo vigente cuando la declaración tiene voucher; conserva
la revisión de declaraciones históricas sin archivo. Confirmación y evento de correo
son atómicos. SMTP entrega un PDF de recepción; rechazo envía el motivo en texto.
El fallo SMTP no revierte la decisión financiera. ENVIADO indica aceptación SMTP,
sin acreditar lectura o llegada a bandeja de entrada. No es una factura tributaria.

**Adaptación incompatible:** clientes previos deben enviar voucher en nuevas
transferencias e importe/fecha en efectivo. Las claves de transferencia incluyen
hash y tipo del archivo; repetir clave con otra carga devuelve 409. El efectivo
repetido conserva los datos originales y rechaza cambios en importe/fecha.

Operación, configuración, retención y publicación manual:
[Pago por transferencia y efectivo](esp/pagosTransferenciaEfectivo.md).

## HU-26 y HU-64 — Sesiones virtuales seguras

Las rutas de reuniones existentes se describen en [reuniones.md](reuniones.md).
Cambios y rutas nuevas:

| Método/ruta | Actor | Resultado |
| --- | --- | --- |
| POST /api/reuniones | ADMIN o INSTRUCTOR asignado a la sesión | 201. Otro instructor o colegiado: 403. La pantalla queda restringida por defecto y el mínimo de asistencia en 70 % |
| PATCH /api/reuniones/:id/politicas | ADMIN o INSTRUCTOR asignado | `{camaraPermitida,microfonoPermitido,pantallaPermitida,manoPermitida,porcentajeMinimo:1..100,grabacionPrevista}` estricto; 200 con la reunión. 409 si está cancelada o finalizada, o si cambia `grabacionPrevista` después de iniciar. Deja de responder 422 a las restricciones |
| POST /api/reuniones/:id/credencial | Instructor, ADMIN o inscrito con acceso | Cuerpo opcional `{aceptaGrabacion?:boolean}`. El inscrito lleva `context.user.lobby=true` solo en modo `TODOS`. Los anfitriones entran directamente. Con grabación prevista, 422 `AVISO_GRABACION_PENDIENTE` hasta aceptar; la aceptación se registra con fecha |
| POST /api/reuniones/:id/participantes/:usuario/retirar | ADMIN o INSTRUCTOR asignado | 200 `{accesoRevocado:true}` para una cuenta inscrita o un identificador `invitado-<uuid>` de esta reunión. La sala del moderador cierra las conexiones activas |
| POST /api/reuniones/:id/finalizar | ADMIN o INSTRUCTOR asignado | Fija `finalizadaEn`, cierra conexiones abiertas y registra la asistencia virtual en la misma transacción |
| GET /api/reuniones/:id/asistencia | ADMIN o INSTRUCTOR asignado | 409 antes de finalizar. 200 `{porcentajeMinimo,iniciadaEn,finalizadaEn,resultados:[{usuarioIdentificador,nombre,segundosConectados,porcentaje,cuenta,expulsado}]}` |
| PUT /api/reuniones/:id/sala-espera | ADMIN o instructor asignado | Reunión programada o iniciada. Recibe y devuelve `{modo}` con `INVITADOS` o `TODOS`. 422 con un modo inválido |
| POST /api/reuniones/:id/invitaciones | ADMIN o instructor asignado | 201 `{codigo}` para un único canje. 409 con la sala cerrada |
| GET /api/publico/invitaciones/:codigo | Público | `{titulo,sesion,inicioProgramado,grabacionPrevista}`. Consultar el enlace no lo consume |
| POST /api/publico/invitaciones/:codigo/credencial | Público | `{nombre,aceptaGrabacion?}`, nombre de 3 a 120 caracteres. Devuelve la credencial de sala más `identificador` y `politicas`. 409 antes de iniciar, 422 si falta aceptar una grabación prevista |
| POST /api/jitsi/events/acceso | Prosody con el mismo Bearer de eventos | `{sala,id,conexion}` tras verificar el JWT. 200 `{espera:boolean}` o 403 al perder acceso, cambiar la conexión del invitado o cerrar la sala |
| POST /api/jitsi/events/occupant/joined, /occupant/left, /room/created, /room/destroyed | Prosody (`event_sync`), sin sesión de usuario | `Authorization: Bearer <jitsiEventosSecreto>`; 401 si no coincide, 503 sin secreto configurado, 422 con cuerpo inválido. Cuerpo máximo 16 KiB. Idempotente por reunión y `occupant_jid`; ignora salas desconocidas o no iniciadas |

Las dos rutas públicas comparten un límite de 60 solicitudes por minuto por IP.
Los enlaces desconocidos, usados, cancelados o finalizados responden 404
`INVITACION_NO_VALIDA`. El canje devuelve un JWT con `lobby=true` y
`moderator=false`. Los eventos de `invitado-<uuid>` se aceptan sin registrar
tiempo ni generar asistencia o constancias.

`GET /api/reuniones/:id` añade `salaEspera` (por defecto `INVITADOS`), `manoPermitida`, `porcentajeMinimo`,
`grabacionPrevista`, `iniciadaEn` y `finalizadaEn`. Una asistencia virtual que alcanza
el mínimo se guarda en `attendances` con `origen='VIRTUAL'` y cuenta para el 80 %
del certificado; una asistencia QR previa se conserva. Detalle y evidencia:
[sesiones virtuales seguras](esp/sesionesVirtuales.md).

## HU-66 — Grabaciones de las sesiones

Aplica `0070-grabacionesSesion.sql`. La interfaz está activa por defecto.
`VITE_GRABACIONES=false` permite mantener un servidor anterior. La clave de
servidor `youtubeClaveApi` de HU-37 habilita la comprobación de YouTube.
Los enlaces de Drive no requieren esa clave.

| Ruta bajo `/api` | Resultado |
| --- | --- |
| GET `/cursos/:id/grabaciones` | Curso, `puedeGestionar`, `disponibles`, `disponiblesHasta` (fecha de Lima), `venceEn` (instante ISO) y `grabaciones` |
| PUT `/cursos/:id/sesiones/:sesionId/grabacion` | Recibe `{url}` y devuelve la fila guardada. Una grabación por sesión |
| DELETE `/cursos/:id/sesiones/:sesionId/grabacion` | Retira el enlace y responde 204 |

Se admiten cursos publicados o cerrados con sesiones presenciales, virtuales
o híbridas. El administrador y el instructor asignado gestionan las sesiones
al finalizar el horario en Lima. Se omiten las canceladas. El colegiado
necesita inscripción confirmada con acceso al contenido. Las respuestas son
privadas y usan `no-store`. No se genera asistencia ni progreso por reproducir.

Cada fila incluye `sesionId`, `sesion` («Sesión N · Tema» en orden de fecha,
hora e identificador), `fecha`, `puedeGestionar`, `url` y `duracionMinutos`.
Sin publicación el enlace y la duración son nulos. Tres meses calendario
después de `cerradoEn`, el listado devuelve `disponibles: false`, el límite
y una lista vacía. El plazo controla la visibilidad en la plataforma.
Los permisos del archivo externo se administran en su proveedor.

- YouTube admite enlaces HTTPS individuales de `youtu.be` o `/watch?v=…`.
  Se comprueba el video antes de guardar y se redondea su duración al minuto
  superior. Las grabaciones admiten videos públicos o no listados insertables
  siguiendo las demás comprobaciones de HU-37. Las lecciones siguen requiriendo
  videos no listados. El proceso de revisión diaria actualiza la duración
  y deja de servir al colegiado los videos no disponibles o sin verificación
  vigente en los últimos 30 días.
- Drive admite enlaces HTTPS de archivo de `drive.google.com` en
  `/file/d/{id}`, `/view` o `/preview` como sufijos y `/open?id={id}`.
  Se valida el formato y se recuerda restringir el acceso. La duración es
  nula y la aplicación no solicita acceso al archivo privado.
- Se devuelve 403 sin permiso, 404 si la sesión no pertenece al curso,
  409 antes del fin o al vencer el plazo, 422 `ENLACE_NO_VALIDO` ante
  enlaces o videos inválidos y 503 `YOUTUBE_NO_DISPONIBLE` si falla la consulta.
  Un fallo mantiene intacta la grabación previa.
- `cambiosGrabacion` registra curso, sesión, autor, fecha y acción sin enlaces.
  La publicación crea un aviso por inscripción confirmada en la misma
  transacción. Repetir el enlace, reemplazarlo o retirarlo no duplica el aviso.

## HU-36 — Modalidad por sesión y cursos híbridos

| Método/ruta | Cambio |
| --- | --- |
| POST /api/cursos/:id/sesiones, POST /api/clases, PUT /api/clases/:id | Campo opcional `modalidad`: `PRESENCIAL`, `VIRTUAL` o `AMBAS` (otro valor → 422). Sin él: `PRESENCIAL` al crear y la actual al editar. `lugar` es obligatorio salvo en `VIRTUAL`, que guarda «Aula virtual». Recalculan la modalidad del curso y sincronizan su sala en la misma transacción |
| POST /api/clases/:id/cancelar | Recalcula el curso y cancela las salas programadas o iniciadas de la sesión |
| POST /api/cursos/:id/sesiones | 409 `CURSO_GRABADO` si el curso es grabado |
| POST /api/cursos, GET /api/catalogo/cursos/pagina | `modalidad` admite `GRABADO` (alta y filtro) |
| GET /api/cursos/:id | `modalidad` calculada: todas presenciales → `PRESENCIAL`; todas virtuales → `VIRTUAL`; mezcla o «ambas» → `HIBRIDA`; sin sesiones programadas, la elegida al crear. Cada sesión trae `modalidad` y `reunion: {identificador,estado} \| null` (solo para ADMIN, instructor asignado o colegiado con acceso al curso) |
| GET /api/clases/:id/qr, POST /api/asistencia/marcar | 409 `SESION_VIRTUAL` en sesiones solo virtuales |
| POST /api/reuniones | 409 `SESION_PRESENCIAL` para sesiones presenciales |
| Cierre y constancias | En cursos con sesiones se evalúa el cierre conjunto. En grabados con requisitos o aprobación se evalúa cada inscripción según el [servicio de certificados](../backend/src/services/certificados/certificadosService.ts) |

Las respuestas de clases añaden `modalidad`. El backend no tiene edición general del curso
y la modalidad planificada se fija al crear. La demo
rechaza con 422 `MODALIDAD_CALCULADA` cambiarla a mano cuando hay sesiones programadas.

## HU-62 — Asistencia de la sesión

Usa la migración `0068-asistenciaSesion.sql`. La interfaz se activa por defecto.
Para usar la lista anterior con un servidor antiguo, configura
`VITE_ASISTENCIA_SESION=false` antes del build manual.

Las rutas de sesión usan la base `/api/clases/:id/asistencia`. El administrador
y el instructor de la sesión pueden consultarlas. Delegar la puerta no concede
permisos para corregir, pasar lista ni ver sustentos.

| Método y sufijo | Entrada o resultado |
| --- | --- |
| GET `/sesion` | Modo, permisos de edición, bloqueo y registros con conexión, evidencia y estado |
| PUT `/modo` | `{modo, motivo?}` con `AUTOMATICA` (inicial) o `MANUAL` |
| PATCH `/registros/:participanteId` | `{estado, motivo, tipoJustificacion?, sustento?, confirmarSinEvidencia?}` |
| PUT `/manual` | `{registros: [...]}` con los mismos campos y `participanteId`. Motivo opcional dentro del plazo |
| GET `/registros/:participanteId/historial` | Cambios del más reciente al más antiguo con estados, motivo, autor, fecha, IP y `sustentoId` si sigue disponible |
| GET `/registros/:participanteId/sustentos/:cambioId` | Descarga privada del archivo de ese cambio |
| GET `/exportar/:formato` | PDF o XLSX de la sesión |

Las escrituras devuelven la lista actualizada. El lote manual es atómico y admite
un registro por inscrito. Los estados son `PRESENTE`, `AUSENTE` y `JUSTIFICADA`.
Una justificación exige `PERMISO_PREVIO` o `JUSTIFICACION_POSTERIOR`. El sustento
opcional usa `{archivo, contenidoBase64}` sin prefijo de URL de datos. Se valida
el formato PDF, PNG o JPEG y el tamaño decodificado de hasta 5 MiB por archivo y
20 MiB por lote. Se deniega la descarga a los tres meses calendario del cierre
del curso en Lima. El servidor purga los archivos vencidos al iniciar y cada hora.

- Sin conexión ni QR se exige `confirmarSinEvidencia: true` para registrar presencia.
  El administrador ve el aviso en la lista y en el reporte.
- En modo manual las marcas automáticas quedan como referencia. La última decisión
  explícita prevalece al cambiar de modo. El primer pase manual se registra con
  motivo «Registro manual» si se omite. Una corrección automática exige motivo.
- Desde las 48 horas del fin programado en Lima solo edita el administrador con
  motivo. Emitir una constancia bloquea los cambios de todo el curso, incluso
  si luego se anula. Se conservan la marca original y una bitácora de solo inserción.
- Errores relevantes incluyen 403 por falta de permiso, 404 por inscripción o archivo
  inexistente, 409 por bloqueo, modo incompatible o confirmación pendiente y 422 por
  validación. Todas las respuestas usan `Cache-Control: private, no-store`.

Otras consultas bajo `/api` emplean estos contratos.

| Método y ruta | Acceso y resultado |
| --- | --- |
| GET `/admin/reportes/asistencia-sesiones?filtro=TODAS` | Administrador. Admite también `MANUAL` o `CORREGIDAS`. Cuenta inscritos distintos corregidos y presentes sin evidencia. Se destaca una proporción estrictamente mayor al 30 % |
| GET `/cursos/:id/mi-asistencia/detalle` | Colegiado inscrito. Sesiones iniciadas, estado, motivo, porcentaje y tope. Sin IP ni adjuntos |
| GET `/cursos/:id/asistencia/planilla/:formato` | Administrador o instructor del curso. Al igual que en la sesión, `pdf` y `xlsx` enmascaran el DNI y marcan con asterisco las correcciones y justificaciones |

El tope de `justificacionesMaximas` en Requisitos del curso (0 a 20, inicialmente
1) se comparte con HU-65. Las justificadas se excluyen por orden de sesión hasta
ese límite. El excedente cuenta como falta. El historial descuenta de las horas
del certificado válido los minutos programados de todas las sesiones justificadas
del curso, con mínimo cero. El documento emitido conserva sus horas lectivas.

## HU-63 — Descargas de asistencia

Aplica `0069-descargasAsistencia.sql` después de HU-62. Las dos rutas aceptan
`xlsx` y `pdf`. El administrador puede descargar cualquier archivo. Para el
instructor se comprueba la asignación de la sesión o del curso por separado.
La delegación de puerta no concede permisos de descarga.

| Ruta GET bajo `/api` | Archivo y contenido |
| --- | --- |
| `/clases/:id/asistencia/exportar/:formato` | `asistencia-{id}.{formato}` con inscrito, DNI parcial, estado, hora en Lima y medio |
| `/cursos/:id/asistencia/planilla/:formato` | `planilla-{id}.{formato}` con una fila por inscrito, una columna por sesión y porcentaje |

En modo automático, las correcciones conservan la hora y el medio de la marca
original (QR en el aula, QR o DNI en la puerta, sala virtual). Para el pase
manual o una decisión sin marca previa se informa «Manual» con la hora de la
decisión. Una ausencia sin registro aparece sin hora ni medio.

La planilla usa las sesiones programadas del curso, incluidas las futuras y
excluidas las canceladas, igual que los requisitos de asistencia. Indica P, A o J
y aplica el tope de HU-62 al denominador. Sin sesiones computables se muestra
0 %. Ambos archivos señalan con `*` las correcciones y justificaciones. Solo
incluyen los últimos cuatro dígitos del DNI y omiten motivos y sustentos.

El encabezado identifica el curso, la sesión o periodo y la descarga en hora
de Lima. Antes de enviar el archivo se guarda su nombre, usuario y fecha en
`descargasAsistencia`. La auditoría acredita la generación en el servidor.
Con permisos insuficientes se devuelve 403, con formato inválido 422 y sin
inscritos o sesiones programadas 409 `SIN_REGISTROS`. En esos casos no se
genera ni se registra un archivo.

## HU-39 — QR personal y asistencia en la puerta

La puerta la atiende el administrador o el encargado efectivo de la sesión.
El instructor que dicta la clase queda encargado por defecto. El administrador
puede delegar en otro instructor activo. Esa delegación permite registrar
asistencia en la sesión asignada y conserva los permisos habituales de
gestión y proyección. El encargado descubre las sesiones delegadas en
«Mis clases → Encargos de asistencia».

| Método y ruta | Rol | Respuesta |
|---|---|---|
| `GET /api/participante/mi-qr` | Agremiado | `200 { token, nombre, dniParcial, habilitado, proximaSesion }` |
| `GET /api/participante/mi-qr/pdf` | Agremiado | `200 application/pdf` como descarga con la misma credencial, el nombre y DNI parcial |
| `GET /api/instructor/clases/puerta` | Instructor | `200` con las sesiones que se le delegaron |
| `GET /api/clases/:id/asistencia/puerta` | Admin, encargado | `200 { clase, inscritos, presentes, recientes, verListaCompleta }` |
| `POST /api/clases/:id/asistencia/puerta/buscar-dni` | Admin, encargado | `200 { resultados: [{ participante, horaRegistro }] }` |
| `POST /api/clases/:id/asistencia/puerta` | Admin, encargado | `201 { marcaId, participante, horaRegistro, metodo }` |
| `DELETE /api/clases/:id/asistencia/puerta/:marcaId` | Admin, encargado que creó la marca | `204` y rectificación auditada |

- Las respuestas de estas rutas usan `Cache-Control: private, no-store`. La
  credencial personal tiene un identificador aleatorio y firma HMAC de propósito
  propio. Conserva el código mientras sigan vigentes el identificador y
  `QR_SECRET`. Un cambio de secreto requiere volver a descargar los PDF impresos.
- `participante` incluye `{ id, nombre, dniParcial }`. El DNI parcial muestra
  los cuatro últimos dígitos en el formato `•••• 5678` o devuelve `null`.
  El indicador `habilitado` requiere un padrón vigente, habilitación positiva
  y vínculo verificado con la cuenta. La elegibilidad para la sesión se
  decide por cuenta activa, inscripción y acceso al curso.
- `proximaSesion` es `{ id, titulo, fecha, horaInicio, horaFin, lugar }` de
  la próxima sesión presencial o híbrida programada a la que tiene acceso,
  en hora de Lima, o `null`. En una clase independiente se usa su nombre.
- La consulta exacta recibe `{ dni: "01234567" }` en el cuerpo. Conserva
  ceros iniciales, acepta 30 búsquedas por minuto por operador y devuelve
  únicamente inscritos activos con acceso vigente. Consultar deja intacto
  el contador. Si ya hay marca, `horaRegistro` contiene la hora de Lima.
- El cuerpo de registro acepta exactamente `{ token }` o `{ participanteId }`.
  El método devuelto es `"QR"` o `"DNI"`. `recientes` incluye hasta cuatro
  marcas de puerta con esa misma forma. Los conteos incluyen las marcas
  vigentes de cualquier método del conjunto de inscritos elegibles.
- La unicidad por sesión y agremiado cubre QR personal, DNI, QR rotatorio y
  asistencia virtual. «Deshacer» corrige la marca exacta de puerta y conserva
  la trazabilidad del actor, la sesión, el método y la hora. Las marcas siguen
  visibles en el listado general y se usan en la asistencia del curso.

| Código | HTTP | Cuándo |
|---|---|---|
| `SIN_PERMISO` | 403 | El usuario autenticado carece de permiso para la puerta |
| `QR_PERSONAL_INVALIDO` | 422 | Firma inválida, credencial desconocida o de otro flujo |
| `DNI_INVALIDO` | 422 | El cuerpo no contiene exactamente ocho dígitos en texto |
| `VALIDACION` | 422 | Cuerpo de marcado sin un selector válido y exclusivo |
| `NO_INSCRITO` | 409 | La persona carece de matrícula con acceso vigente. El error omite sus datos de perfil |
| `ASISTENCIA_YA_REGISTRADA` | 409 | La marca ya existe. `details` incluye el participante y la hora previa |
| `ASISTENCIA_CAMBIO` | 409 | La marca en conflicto se rectificó durante la solicitud |
| `MARCA_NO_RECTIFICABLE` | 409 | La marca ya se corrigió o está fuera del alcance de «Deshacer» |
| `SESION_VIRTUAL`, `CLASE_CANCELADA`, `CURSO_CERRADO` | 409 | El estado de la sesión o del curso impide la operación |
| `QR_ROTATORIO_DESACTIVADO` | 409 | Se intenta emitir o usar el QR rotatorio de una sesión con esa alternativa desactivada |
| `LIMITE_PETICIONES` | 429 | El operador superó el límite de consultas de DNI. Incluye `Retry-After` |


## SCRUM-202 — «Programar sesión» con modalidad, lugar y sala (HU-36, Figma S3 6.1–6.4)

Pantallas: `/admin/cursos/:id/sesiones` (lista con «Editar») y
`/admin/cursos/:id/sesiones/nueva` o `/:sesionId/editar` (formulario). La simulación está en
`frontend/src/mocks/cursos.ts` y su prueba en `mocks/sesionesCurso.test.ts`.

**Hoy ya funciona con el backend actual:** el frontend sigue enviando `nombre` («Sesión N»),
`fecha`, `horaInicio`, `horaFin`, `modalidad` y `lugar` (`"<aula>, <sede>"`, vacío si es virtual).
Los campos de asistencia de HU-39 se guardan como configuración de la sesión. Sede, aula y las políticas de sala de este formulario siguen descritas como contrato de diseño.

| Método y ruta | Cambio pedido |
|---|---|
| `POST /api/cursos/:id/sesiones` | Programa la sesión y guarda la configuración de asistencia |
| `PUT /api/clases/:id` | Edita la configuración. El formulario envía `cursoId` e `instructorId` del curso |
| `GET /api/cursos/:id` | El administrador recibe la configuración de puerta de cada sesión presencial o híbrida |

| Campo | Tipo | Cuándo se envía | Regla |
|---|---|---|---|
| `sede` | texto ≤ 120 | `PRESENCIAL` y `AMBAS` | Una de las sedes del CPPP (hoy la lista está fija en `paginas/cursos/sesiones/reglasSesion.ts`) |
| `aula` | texto ≤ 100 | `PRESENCIAL` y `AMBAS` | Aula o referencia, obligatoria si hay sede |
| `encargadoId` | id de instructor activo o `null` | `PRESENCIAL` y `AMBAS` | Quien registra en puerta. `null` usa al instructor de la sesión. La lista sale de `GET /api/cursos/instructores` |
| `qrRotatorio` | booleano | `PRESENCIAL` y `AMBAS` | `true` habilita el QR que proyecta el instructor. El formulario nuevo comienza en `false` y los clientes anteriores conservan `true` al omitirlo en el alta |
| `sala` | objeto | `VIRTUAL` y `AMBAS` | `{ grabacionPrevista, pantallaPermitida, microfonoPermitido, manoPermitida, porcentajeMinimo: 1..100 }`, con las mismas claves de `PATCH /api/reuniones/:id/politicas`. Al crear la sala de la sesión se usan estos valores |

- Para `VIRTUAL`, el backend ofrece el registro mediante la sala y el formulario omite los campos de puerta. Al editar con los campos de asistencia omitidos se conserva la preferencia almacenada.
- Valores por defecto de `sala` (HU-26): sin grabación, sin compartir pantalla, sin micrófono, mano levantada permitida, 70 %.
- Datos inválidos → `422 VALIDACION` con `fields` por campo, como hoy.

La asignación de puerta usa instructores activos. La procedencia de la lista de sedes sigue pendiente de definir con el equipo.

## SCRUM-187 — Página pública del curso (HU-22, Figma S3 5.0–5.2)

Las pantallas `/`, `/capacitaciones`, `/capacitaciones/:id` y el enlace corto `/c/:id`
están disponibles sin sesión. La ficha usa `GET /api/publico/cursos/:id` en el backend
real y en la demo (`frontend/src/mocks/cursos.ts`, pruebas en `mocks/cursosS3.test.ts`).

| Método y ruta | Sesión | Respuesta |
|---|---|---|
| `GET /api/publico/cursos/:id` | No requiere | `200` con los campos de `GET /api/publico/cursos` (cada `item`) más `tipoCertificado`, `notaMinima`, `requisitoAsistencia`, `sesiones` y `vigente` |
| | | `404 CURSO_NO_EXISTE` si el ID no es válido, no existe o no está `PUBLICADO`. `Cache-Control: no-store` |

- Un curso publicado con fecha de fin pasada se consulta con `vigente: false`; la ficha
  muestra «Curso finalizado» y no ofrece «Inscribirme» (HU-40).

- `sesiones`: solo las `PROGRAMADA`, ordenadas por fecha y hora, cada una con
  `{ id, nombre, fecha, horaInicio, horaFin, lugar, modalidad }`. **Sin** `reunion`,
  `encargadoId`, `sala`, inscritos ni datos personales.
- No incluye `modulos`, material, `miInscripcion` ni `estado`.
- «Inscribirme» sin sesión lleva a `/login?curso=:id`; al entrar se vuelve a `/cursos/:id`
  (mismo flujo de HU-22). El botón «Iniciar sesión» del encabezado también conserva el curso.

## SCRUM-208 — Sala de espera y controles del anfitrión (HU-26, Figma S3 9.1–9.4)

La sala (`/reuniones/:identificador`) usa las rutas de HU-26 ya existentes. Cambios pedidos:

| Método y ruta | Cambio |
|---|---|
| `POST /api/reuniones/:id/participantes/:usuario/retirar` | Cuerpo opcional `{ motivo?: string ≤ 300 }`. Guardarlo en la auditoría junto a `retiradoEn` (hoy el backend lo ignora sin fallar) |
| `POST /api/reuniones/:id/credencial` | Para quien no está inscrito o no tiene acceso, responder `403` (o `404` si la reunión no existe): el frontend muestra «No puedes entrar a esta sala» |
| `PATCH /api/reuniones/:id/politicas` | El interruptor «Levantar la mano» del panel de permisos lo usa en plena sesión con `manoPermitida`; debe aceptarse con la reunión `iniciada` |

La sala usa Jitsi para admitir o rechazar solicitudes. Al rechazar un invitado también revoca su acceso en la API. Ofrece «Admitir inscritos» solo para inscritos vigentes, silenciar a una persona o a todos, «Dar la palabra»
(moderación de audio), y los permisos de pantalla, micrófono y cámara en la llamada.
Al ser retirado (`KICKED`) o no admitido, el colegiado ve su pantalla final.

**Pendiente de definir:** el interruptor «Usar el chat» del Figma y el contador «REC 00:42:10»
necesitan soporte del servidor (permiso de chat y estado real de la grabación); por ahora la
sala muestra «REC» cuando la grabación está anunciada y no ofrece apagar el chat.

## Sprint 3 — Cursos: portada, precios, cobro y compartir (SCRUM-181/182, 184/185, 190/191, 193)

Simulación: `frontend/src/mocks/cursos.ts`; especificación ejecutable: `mocks/cursosS3.test.ts`.

| Método y ruta | Actor | Cuerpo y respuesta |
|---|---|---|
| `POST /api/cursos` | ADMIN | Acepta `portada` opcional con el mismo objeto de `PUT …/portada`. Si la portada no es válida responde `422` con `fields.portada` y no crea el borrador (HU-51) |
| `PUT /api/cursos/:id/portada` | ADMIN | `{ nombre, tipo: "image/jpeg"\|"image/png"\|"image/webp", contenidoBase64 }` estricto. `200 { portadaUrl }`. Archivo de más de 1 048 576 bytes → `422 PORTADA_MUY_PESADA`; tipo real distinto, archivo dañado, animado, de más de 16 MP o que no es exactamente 16:9 tras orientar la foto → `422 VALIDACION` con `fields.portada`. Cuerpo mayor a 1,75 MiB → `413`. Un rechazo conserva la portada anterior |
| `DELETE /api/cursos/:id/portada` | ADMIN | `204`, también si ya no tenía portada. El curso vuelve a la portada por defecto de su categoría |
| `GET /api/cursos/:id/portada` | Con sesión y permiso de ver el curso | JPEG de 1280 × 720 con `Cache-Control: private, no-store`. `404 PORTADA_NO_EXISTE` sin portada. Lo usa la vista previa de borradores y cerrados |
| `GET /api/publico/cursos/:id/portada/:version/:variante` | Sin sesión | Solo la versión vigente de un curso `PUBLICADO`. `miniatura` (WebP ≤ 352 px), `tarjeta` (WebP ≤ 704 px) o `grande` (JPEG 1280 × 720). `Cache-Control: public, no-cache`, `ETag` y `nosniff`; `304` con `If-None-Match`. Otro estado, versión o variante → `404 PORTADA_NO_EXISTE` |
| `PATCH /api/cursos/:id/cobro` | ADMIN | `{ modalidadCobro: "PREVIO"\|"CERTIFICADO"\|"GRATUITO", costo, precioGeneral?, plazoPagoMinutos\|null, versionCobro }` estricto. `200` con el curso y `versionCobro + 1`. `GRATUITO` ⇔ `costo = 0`; `PREVIO` ⇔ hay plazo. Curso cerrado o `versionCobro` desactualizada → `409` |
| `GET /api/publico/cursos/:id/compartir` | Sin sesión | `200 { url, enlaceCorto, vistaPrevia: { titulo, descripcion, categoria, imagen } }` para cursos `PUBLICADO`; si no, `404`. `url` es `<origen>/c/:id`, con el origen de `catalogoOrigenPublico` o `FRONTEND_URL` (nunca el `Host` de la petición). `imagen` es `{ url, ancho: 1280, alto: 720, tipo: "image/jpeg" }` o `null` (ilustración de la categoría). Origen no válido → `503 ORIGEN_NO_CONFIGURADO` |
| `GET /api/publico/cursos?cobro=` | Sin sesión | Filtro nuevo `cobro`: `PREVIO`, `CERTIFICADO` o `GRATUITO` (otro valor → `422`) |

Campos nuevos del curso (en `GET /api/cursos/:id`, el catálogo y el catálogo público):
`portadaUrl` (`null` → portada por categoría; ruta pública `grande` si está publicado y
privada `/api/cursos/:id/portada?v=` en otro estado), `portadaFuentes` (solo publicados:
`[{ url, ancho }]` de `miniatura` y `tarjeta` para `srcset`), `precioGeneral` (precio para no colegiados;
si falta se usa `costo`), `modalidadCobro`, `plazoPagoMinutos`, `versionCobro` y `categoria`.

- El backend real guarda `precioGeneral` en `POST /api/cursos` y
  `PATCH /api/cursos/:id/cobro`. El formulario de creación envía ambos importes,
  incluso cuando coinciden. La edición de importes por `PUT /api/cursos/:id` solo está en la simulación.
  En el catálogo real, `null` indica que la tarifa general está por configurar.
- `GET /api/cursos/:id` añade `miPrecio` para el agremiado:
  `{ tipo: "COLEGIADO"|"GENERAL", importe, dniParcial: "•••• 5678"|null, enPadron }`.
  Se cotiza al titular cuando se habilita HU-43. Una afiliación habilitada y
  vinculada a su cuenta usa `costo`. Un DNI ausente del padrón vigente usa
  `precioGeneral`. Si falta un requisito, el detalle informa `impedimentoInscripcion`.
  El catálogo público informa `admiteExternos: true` si la opción está activa
  y la oferta la permite.
- `POST /api/cursos/:id/inscribirme` recibe `{ versionCobro, tipoPrecio? }`.
  Con HU-43 activa, ambos campos se requieren para un alta nueva. Si cambia la
  versión o el tipo cotizado, devuelve `409 COBRO_MODIFICADO` y se vuelve a
  cargar el curso. Con cobro `PREVIO` responde
  `estado: "PENDIENTE_PAGO"` y el frontend pasa a `/cursos/:id/pagar`.
  Los impedimentos de identidad o afiliación devuelven `403` y la tarifa
  general sin configurar devuelve `409`. Si el padrón está indisponible, el
  detalle informa `PADRON_NO_DISPONIBLE`. Se permite solicitar la verificación
  sin cotización y el POST devuelve `202` según HU-33.

## Sprint 3 — Pagos del agremiado y bandeja del administrador (SCRUM-196/198, 199/201, HU-32, HU-54)

Las dos consultas de la tabla corresponden a la [simulación MSW](../frontend/src/mocks/pagos.ts).
La [API de pagos](../backend/src/controllers/pagos/pagosController.ts) carece de
esos listados específicos. Para gestionar un pago con el backend real, usar
`/admin/pagos/conciliar` con la referencia de la obligación. La consulta
`GET /api/pagos/:id` permite revisar las operaciones, transferencias e incidencias.

| Método y ruta | Actor | Respuesta |
|---|---|---|
| `GET /api/pagos/bandeja?estado=&buscar=` | ADMIN | `200 { resumen: { enRevision, confirmadosMes, rechazadosMes }, items }`. `estado`: `EN_REVISION`, `CONFIRMADO` o `RECHAZADO`. `buscar` compara nombre, código de orden, número de operación y DNI. Primero los `EN_REVISION`, luego por fecha descendente |
| `GET /api/pagos/pendientes?dni=` | ADMIN | Para «Registrar pago en efectivo». `200 { agremiado: { nombre, dniParcial }, pagos: [{ pagoId, codigoOrden, cursoTitulo, concepto, importeCentimos }] }`. DNI sin 8 dígitos → `422`; desconocido → `404 DNI_NO_ENCONTRADO` |

Cada `item` de la bandeja: `{ pagoId, operacionId, codigoOrden, agremiado: { nombre, dniParcial },
cursoTitulo, concepto, importeCentimos, medio: "TRANSFERENCIA"|"IZIPAY"|"EFECTIVO", detalleMedio,
referencia, fecha, estado }`.

Campos nuevos de `GET /api/pagos/:id`:
- `codigoOrden` («ORD-2026-00482»): el agremiado lo escribe en el concepto de la transferencia.
  Si falta, el frontend lo arma con el id.
- `opcionesEnLinea` contiene el desglose por instrumento y la cotización necesaria para las altas de HU-54.
- `venceEn`: fin del plazo para pagar (cuenta regresiva de la pantalla).
- `POST /api/pagos/:id/efectivo` con un importe distinto del pago → `422 IMPORTE_NO_COINCIDE` con `fields.importe`.
- El rechazo de un voucher envía uno de los motivos de `MOTIVOS_RECHAZO` (`servicios/pagos.ts`) o un texto libre.

## HU-31 · Notificaciones personales

La campana aparece en el encabezado con sesión. La actualización ocurre al
abrirla, al volver a la pestaña y cada 30 segundos con la página visible.
Abrir la lista mantiene el contador. Seleccionar un aviso registra la primera
lectura antes de navegar. Si la solicitud falla, el panel permite reintentar.

| Método y ruta | Comportamiento |
|---|---|
| `GET /api/notificaciones` | Devuelve `{ items, noLeidas, siguiente }` del titular en orden descendente de ID. `limite` admite 1–50 y por defecto vale 15. Pasar `siguiente` como `antesDe` para consultar la página anterior en el tiempo. Un cursor nulo indica el final. |
| `PUT /api/notificaciones/:id/lectura` | Sin parámetros de usuario. Devuelve `200 { leidoEn }` y conserva la fecha en solicitudes repetidas. Un ID ajeno o inexistente devuelve 404. |

Ambas rutas requieren autenticación (401) y devuelven `Cache-Control: private,
no-store`. Las entradas inválidas devuelven 422. El contador incluye toda la
bandeja. Cada aviso contiene `id`, `tipo`, `nombre` del curso o sesión,
`cursoId`, `claseId`, `creadoEn` y `leidoEn`. Las fechas son ISO 8601.
La lectura y los identificadores que no correspondan son nulos.

| Tipo | Destino al abrir |
|---|---|
| `inscripcion` | Curso confirmado |
| `inscripcionClase`, `sesionModificada`, `sesionCancelada` | Detalle de la clase |
| `grabacion` | Apartado Grabaciones del curso, sin URL externa en el aviso |
| `reserva`, `pago`, `rechazo` | Pago del curso |
| `conciliacion` | Estado del curso, sin dar por confirmada la inscripción |
| `certificado`, `correccion` | Mis certificados |
| `anulacion` | Historial |

La migración `0056-avisosUsuario.sql` inicia las bandejas vacías. Cada evento
nuevo se guarda en su transacción y se deduplica por titular, tipo y evento.
La reserva y su posterior confirmación son eventos distintos. El envío SMTP
y la lectura personal son independientes. La demo conserva avisos en memoria
durante la sesión de la aplicación y se reinicia al recargar.

## SCRUM-211 — Plantillas de correo con la identidad del CPPP (HU-29)

Las cinco plantillas del Figma S3 10.1–10.5 están en [docs/correos](correos/README.md):
inscripción confirmada, pago aprobado, pago rechazado, cambio de sesión y constancia emitida,
con la lista de campos que el backend debe reemplazar en cada una.

`GET /api/admin/notificaciones/correo` requiere el rol ADMIN. Acepta
`tipo`, `estado`, `pagina` (1–1000) y `limite` (1–50, 25 por defecto).
Los tipos son `INSCRIPCION_CONFIRMADA`, `COMPROBANTE`, `RECHAZO`,
`CAMBIO_SESION` y `CONSTANCIA_EMITIDA`. Los estados son `PENDIENTE`,
`ENVIANDO`, `ENVIADO`, `FALLIDO`, `INCIERTO` y `OMITIDO`.

Devuelve `items`, `pagina`, `haySiguiente`, `habilitado` y `resumen`.
Cada fila expone el ID, tipo, estado, curso, pago si corresponde, número
de intentos, creación, aceptación SMTP, próximo intento y un código de
error normalizado. El resumen indica pendientes, fallidos, inciertos y la
fecha del pendiente más antiguo. La respuesta usa `private, no-store`.
Las cuentas no administradoras reciben `403` y las solicitudes anónimas,
`401`. Los cuerpos, adjuntos, direcciones y respuestas SMTP se mantienen
fuera de esta consulta.

El correo incluye un enlace HTTPS al curso o al historial propio. El destino
usa la sesión y los permisos existentes. Los comprobantes de pago conservan
su PDF y su historial. El estado `ENVIADO` registra la aceptación por SMTP.

## HU-19 · Evaluaciones y certificados de aprobación

| Método y ruta | Rol | Contrato |
| --- | --- | --- |
| GET /api/cursos/:id/politica-evaluacion | ADMIN | Devuelve `{notaMinima,intentosMaximos}`. Un curso nuevo parte de 14/20 y 2 intentos. |
| PATCH /api/cursos/:id/politica-evaluacion | ADMIN | Recibe los mismos campos y devuelve los valores guardados para futuras publicaciones. |
| GET /api/cursos/:id/evaluaciones/gestion | INSTRUCTOR asignado | Devuelve modalidad, indicador `avanceMedido`, videos del curso y evaluaciones del instructor con su clave de autoría. |
| POST /api/cursos/:id/evaluaciones/gestion | INSTRUCTOR asignado | Crea un borrador y devuelve 201. |
| PUT /api/cursos/:id/evaluaciones/:evaluacionId | INSTRUCTOR asignado | Guarda cambios en un borrador. |
| POST /api/cursos/:id/evaluaciones/:evaluacionId/publicar | INSTRUCTOR asignado | Fija preguntas, política y lecciones obligatorias. Repetir la publicación conserva la versión publicada. |
| GET /api/cursos/:id/evaluaciones | AGREMIADO inscrito con acceso vigente | Devuelve `{titulo,modalidad,lecciones,evaluaciones}` con avance y estado propios. |
| GET /api/cursos/:id/evaluaciones/:evaluacionId | AGREMIADO inscrito con acceso vigente | Devuelve el resumen y preguntas con IDs, enunciados y opciones sin la clave. |
| POST /api/cursos/:id/evaluaciones/lecciones/:leccionId/completar | AGREMIADO inscrito con acceso vigente | Registra avance y devuelve `{completada:true}`, también si la lección ya estaba completa. |
| POST /api/cursos/:id/evaluaciones/:evaluacionId/intentos | AGREMIADO inscrito con acceso vigente | Recibe `{operacionId,respuestas:[{preguntaId,opcionId}]}` con IDs UUID. Devuelve `{nota,aprobado,estado}`. |
| POST /api/cursos/:id/evaluar-inscripcion | ADMIN | Para un grabado de aprobación publicado, recibe `{agremiadoId}` y devuelve `{codigo,retenida,pagoId?}`. Reintentar recupera la emisión o retención existente. |

El borrador acepta `{titulo,oficial,preguntas:[{enunciado,opciones,correcta}],leccionesIds}`.
`correcta` es el índice de la opción, empezando por cero. Puede haber una evaluación
oficial publicada por curso. Una salida de un grabado con avance por lecciones
requiere que el instructor seleccione al menos un video del curso. En modo
medido, una nueva salida utiliza todos los videos obligatorios configurados.

Las evaluaciones privadas usan `Cache-Control: no-store`. El estado de intento
incluye `mejorNota`, `aprobado`, `intentosUsados`, `intentosRestantes` y `finalizado`.
Un bloqueo, agotamiento o conflicto al reenviar devuelve 409 con `details.estado`.
Un envío incompleto o inválido devuelve 422 sin consumir el intento. Repetir la
misma operación con las mismas respuestas devuelve la nota original y el saldo
actual.

Los listados administrativos de cierre y certificados añaden `evaluacion` por
inscripción en cursos de aprobación. Para grabados, `evaluacionIndividual: true`
indica que la certificación se hace por inscripción. La mejor nota se conserva en
el PDF y en el documento privado. La verificación pública del QR conserva sus
campos de vigencia, sin publicar nota ni DNI.

[Especificación de HU-19](esp/sprints/aprendizaje/hu-19/SPEC.md).

## HU-30 · Autorizar un intento adicional

El administrador y el instructor asignado pueden consultar el listado y
autorizar un intento en un curso publicado. Las dos rutas requieren sesión
y usan `Cache-Control: no-store`. Un agremiado o instructor ajeno recibe 403.

| Método y ruta | Contrato |
| --- | --- |
| `GET /api/cursos/:id/evaluaciones/intentos-agotados` | Parámetro opcional `pagina` a partir de 1. Devuelve `{ items, hayMas }` con hasta 20 elementos. Cada uno contiene `usuarioId`, `nombre`, `evaluacionId`, `titulo` e `intentosUsados`. |
| `POST /api/cursos/:id/evaluaciones/:evaluacionId/intentos-adicionales` | Recibe `{ usuarioId, intentosUsados, motivo }` con ID de texto y el contador entero del listado. El motivo exige de 1 a 500 caracteres tras recortar espacios. Devuelve 201 con `{ autorizadoEn }` en fecha ISO. |

El servidor verifica la inscripción y el agotamiento bajo el mismo bloqueo
que la rendición. El contador identifica la entrega previa. Una autorización
duplicada, un contador desactualizado o un resultado definitivo producen 409.
Tras una interrupción, actualizar el listado antes de tomar otra decisión.
Un motivo o cuerpo inválido devuelve 422.

La migración `0062-intentosAdicionales.sql` registra cada decisión con el
titular, la evaluación, el número de la entrega previa, el autorizador, la fecha
y el motivo. El aula, el detalle y la entrega de HU-19 mantienen el máximo
publicado. El estado incluye `intentosAdicionales` cuando se otorgó al menos
uno y suma las autorizaciones al calcular `intentosRestantes`. El colegiado
no recibe los datos de auditoría.

[Especificación de HU-30](esp/sprints/aprendizaje/hu-30/SPEC.md).

## HU-17 · Contenido y avance del curso

Las rutas siguientes están bajo `/api/cursos/:id/avance`. Las respuestas usan
`Cache-Control: private, no-store`. Un colegiado requiere inscripción vigente
y cumplir las reglas de acceso al contenido del curso. Las fechas son instantes
ISO 8601 y el aula las presenta en `America/Lima`.

| Método y ruta relativa | Rol | Contrato |
| --- | --- | --- |
| GET `/:usuarioId` | AGREMIADO titular | Devuelve `{titulo,modalidad,medido,porcentaje,obligatorias,completadas,unidades}`. Consultar el avance de otro usuario devuelve 403. |
| GET `/gestion` | ADMIN o INSTRUCTOR asignado | Devuelve `{titulo,modalidad,estado,medido,unidades,leccionesSalida}` para preparar materiales. |
| GET `/materiales/:materialId` | AGREMIADO | Consulta el material con los permisos de la inscripción del actor. En una lección bloqueada devuelve `403 LECCION_BLOQUEADA` y `details: {leccionId,titulo}` de la lección pendiente que debe terminar. |
| PUT `/materiales/:materialId` | INSTRUCTOR asignado | Guarda `{obligatorio,duracionMs}` y devuelve el material. Antes de medir un video se confirma su duración en el navegador. La activación fija la configuración. |
| POST `/activar` | ADMIN | Activa la medición de un grabado abierto con sus videos obligatorios preparados. Devuelve `{medido:true}`. |
| POST `/materiales/:materialId/visto` | AGREMIADO | Marca un PDF o enlace y devuelve el progreso. Repetir conserva la primera fecha. Para video devuelve 409. |
| POST `/materiales/:materialId/reproducir` | AGREMIADO | Inicia o reemplaza la sesión de reproducción de la inscripción. Devuelve `{sesionId,version,duracionMs,vistoMs,posicionMs,completadaEn}`. |
| POST `/materiales/:materialId/progreso` | AGREMIADO | Recibe `{sesionId,secuencia,desdeMs,hastaMs,posicionMs}`. Devuelve `{vistoMs,posicionMs,completadaEn}`. Tramos discontinuos, fuera de tiempo, fuera de orden o de una sesión sustituida o vencida devuelven 409. |

Cada unidad identifica su módulo y material mediante `id`, `moduloId`,
`modulo`, `titulo`, `tipo` y `url`. La configuración incluye
`obligatorio`, `duracionMs` y `version`. La lectura privada agrega
`vistoMs`, `posicionMs` y `completadaEn`. `vistoMs` corresponde al
tramo acreditado desde el inicio. `posicionMs` puede retroceder al repasar.
En un grabado medido, los videos obligatorios se habilitan por orden de módulo y material.
En el resumen tienen `url: null` y `bloqueo` con el primer requisito pendiente
o con valor `null` si están habilitados. La consulta individual entrega la fuente
autorizada. Iniciar o reportar reproducción de una lección bloqueada devuelve
también `403 LECCION_BLOQUEADA`. La ficha del alumno y el listado de
evaluaciones reservan esas fuentes para la consulta individual.
Cada reporte puede abarcar hasta 10 000 ms. La sesión se vence tras 30 segundos
sin reportes confirmados. El mismo número de secuencia devuelve el estado
persistido dentro de la sesión vigente.

En grabados se pondera el porcentaje por la duración de los videos
obligatorios. La finalización académica se fija al alcanzar el 90 % de cada
video requerido. En otras modalidades se cuentan las unidades obligatorias
completadas. El cuestionario nuevo de un grabado medido exige los videos
obligatorios configurados. Las salidas ya publicadas conservan sus lecciones
y se reconocen sus finalizaciones históricas. Cuando el curso pasa a modo medido,
el detalle de la salida y los intentos nuevos también exigen completar todos los
videos de la secuencia medida. En ese caso, devolver una operación histórica
idéntica recupera su nota sin consumir otro intento. El endpoint manual de HU-19
devuelve 409 si se intenta crear una marca nueva de video en modo medido.

[Especificación de HU-17](esp/sprints/aprendizaje/hu-17/SPEC.md) ·
[Especificación de HU-55](esp/sprints/aprendizaje/hu-55/SPEC.md).

## HU-37 · Lecciones complementarias de YouTube

Rutas bajo `/api/cursos/:id/lecciones`. Requieren autenticación y devuelven
`Cache-Control: private, no-store`. Las escribe el instructor asignado al
curso grabado abierto. El colegiado accede con su inscripción vigente.
El video requiere acceso gratuito dentro del curso.

| Método y ruta relativa | Rol | Contrato |
| --- | --- | --- |
| GET `/` | INSTRUCTOR asignado, AGREMIADO inscrito | Devuelve `{revision,puedeGestionar,lecciones}`. Las filas se ordenan por `orden` y proyectan el estado de la inscripción. |
| POST `/` | INSTRUCTOR asignado | Recibe `{moduloId,titulo,url,operacionId}`. Guarda una lección al final y devuelve 201. La misma operación y datos recuperan la misma lección. |
| PUT `/orden` | INSTRUCTOR asignado | Recibe `{revision,ids}` con todas las lecciones del curso. Devuelve `{revision,lecciones}`. Una revisión anterior devuelve 409. |
| PUT `/:leccionId/pdf` | INSTRUCTOR asignado | Recibe `{contenidoBase64}` con un PDF válido de hasta 5 MB. Guarda o reemplaza el PDF y devuelve `{tienePdf:true}`. |
| GET `/:leccionId/pdf` | INSTRUCTOR asignado, AGREMIADO inscrito | Valida el acceso vigente y descarga el PDF como archivo adjunto. |
| PUT `/:leccionId/estado` | AGREMIADO inscrito | Recibe `{estado:'EN_CURSO' \| 'COMPLETADA'}`. Devuelve el estado guardado y `completadaEn`. La finalización requiere haber abierto la lección. |

Cada lección devuelve `id`, `moduloId`, `modulo`, `titulo`, `orden`,
`youtubeId`, `duracionSegundos`, `tienePdf`, `estado` y `completadaEn`.
Los metadatos vencidos o de un video indisponible devuelven `null` para
`youtubeId` y `duracionSegundos`. La marca de HU-37 corresponde al
seguimiento propio del aula. HU-17 y HU-19 mantienen sus criterios académicos.

Configura `youtubeClaveApi` como secreto de servidor con acceso restringido a
YouTube Data API v3. El alta consulta un video no listado por ID. Los videos
inválidos devuelven 422 y los fallos temporales del proveedor, 503. El
servidor revisa los metadatos por lotes en segundo plano, regenera los vigentes
y depura los caducados a los 30 días de su última verificación. Los cursos
con cobro previo conservan su flujo de contenido existente. Incorporar
una nueva lección de YouTube requiere un curso gratuito para el video y sin
inscripciones vigentes que hayan contratado acceso previo.

[Especificación HU-37](esp/sprints/aprendizaje/hu-37/SPEC.md).

## HU-57 · Términos y consentimiento versionado

`GET /api/legal/vigente` y `GET /api/legal/versiones/:revision` son públicos.
Devuelven `{revision,publicadaEn,terminos,privacidad}`; cada texto contiene
`version`, `titulo`, `contenido` UTF-8 y `huella` SHA-256. Una revisión es un UUID v4;
solo hay paquetes publicados, inmutables. Revisión inexistente: 404; formato inválido:
422; sin publicación vigente: 503 `DOCUMENTO_LEGAL_NO_DISPONIBLE`.

Las altas clásica y Google ahora requieren, además de los campos anteriores,
`aceptaTerminos:true`, `aceptaPrivacidad:true` y `revisionLegal` del paquete mostrado.
Un cuerpo antiguo sin esos campos se rechaza con 422, nunca se completa la decisión
implícitamente. La transacción confirma cuenta, auditoría, aceptación y vínculo Google
cuando corresponda. Un cambio de revisión antes del commit produce 409
`VERSION_LEGAL_CAMBIO`; el intento Google recupera su plazo original para reintentar.

`POST /api/auth/consentimientos`, para INSTRUCTOR/AGREMIADO autenticado, acepta solo
`{revisionLegal,aceptaTerminos:true,aceptaPrivacidad:true}`. Devuelve 200
`{revisionLegal,aceptadaEnLima}`. Repetir la misma decisión vigente conserva la primera
fecha ISO con `-05:00`. Identidad y fecha no se reciben del cliente.

`GET /api/auth/me` conserva `user`/`usuario` y añade `consentimiento` con
`aplica`, `requiereAceptacion`, `disponible`, `revisionVigente`, `revisionAceptada`
y `aceptadaEnLima`. ADMIN no está sujeto al bloqueo ni obtiene una aceptación ficticia.
Las cuentas históricas no se migran como aceptadas. Cada petición privada de
AGREMIADO/INSTRUCTOR requiere la revisión vigente: pendiente devuelve 403
`CONSENTIMIENTO_PENDIENTE` con `details.revisionVigente`. Permanecen disponibles
lectura pública, `/auth/me`, aceptación propia y logout HU-02. Publicar una versión
nueva afecta a la siguiente petición, también con JWT ya abierto; no revierte
operaciones autorizadas anteriormente. Estado/aceptaciones usan `private,no-store`.

La migración aditiva `0063-consentimientoLegal.sql` no publica textos. El operador
debe revisar un artefacto con `estado:"APROBADO"` y referencia real CPPP antes de
ejecutar manualmente `npm run legal:publicar -w backend -- <archivo.json>`.
El comando calcula huellas, serializa la publicación con aceptación, rechaza
borradores/marcadores y no modifica ni reactiva revisiones anteriores. Una repetición
idéntica del paquete vigente es idempotente. Sin texto aprobado no activar esta entrega
en producción: los accesos afectados fallan cerrado sin paquete disponible.

[Especificación y evidencias HU-57](esp/sprints/acceso/hu-57/SPEC.md).
## HU-23 — Reportes de capacitación

Rutas exclusivas de **ADMIN**, con respuesta privada y sin caché. Las fechas
`desde` y `hasta` son inclusivas, en formato `YYYY-MM-DD` y con hora de Lima.
Cada extremo puede omitirse.

| Método y ruta | Consulta | Resultado |
| --- | --- | --- |
| `GET /api/admin/reportes/indicadores` | Fechas y `cursoId` opcional | Horas dictadas, certificados válidos, asistencias registradas, oportunidades y porcentaje. |
| `GET /api/admin/reportes/cursos/:id` | Fechas, `pagina` y `limite` | Curso, totales filtrados y detalle por participante ordenado por nombre e ID. |
| `GET /api/admin/reportes/exportar/:formato` | Fechas y `cursoId` opcional | PDF o Excel `xlsx` con el filtro aplicado. Sin curso, exporta los indicadores generales. |

La página empieza en 1 y tiene 25 filas por defecto, con un máximo de 100.
Las descargas incluyen hasta 10 000 filas y omiten la paginación de pantalla.
El cliente recibe el DNI enmascarado en todos los formatos y los importes en
céntimos en JSON. Los filtros inválidos devuelven 422 y un curso inexistente
devuelve 404. Véanse las [reglas de cálculo y fechas](esp/sprints/reportes/hu-23/SPEC.md).

## HU-28 — Recuperación y perfil

| Método y ruta | Acceso | Entrada y resultado |
| --- | --- | --- |
| `POST /api/auth/recuperar` | Público | `email`. Responde 202 con cuerpo vacío. Envía el enlace a una cuenta activa recuperable si el SMTP está disponible. |
| `POST /api/auth/recuperar/confirmar` | Público | `token`, `password`. Devuelve el ID del titular e invalida las sesiones previas. |
| `GET /api/perfil` | Autenticado | Nombre, DNI, correo, celular, indicador de contraseña local y formación registrada del titular. |
| `PATCH /api/perfil` | Autenticado | `celular` de nueve dígitos que empieza con 9. Devuelve el perfil actualizado. |
| `PATCH /api/perfil/academico` | AGREMIADO | Sustituye la formación propia de HU-59 y devuelve el perfil actualizado. |
| `POST /api/perfil/correo` | Autenticado | `email` nuevo y `password` actual si la cuenta tiene contraseña. Responde 202. |
| `POST /api/perfil/correo/confirmar` | Público | `token` del buzón nuevo. Devuelve el ID del titular e invalida las sesiones previas. |

El servidor almacena una huella por enlace. Los enlaces vencen en 30 minutos,
se consumen por POST y viajan en el fragmento de la URL. El usuario confirma la
operación en la pantalla. La consola administrativa conserva la edición de
nombre y acepta un `dni` válido en altas y ediciones. En una edición, omitir
`email` o `dni` conserva su valor actual.

Para habilitar el correo en el entorno de destino se usa la [configuración de
SMTP de GestionCapa](esp/sprints/acceso/hu-28/SPEC.md) y se aplica previamente
la migración `0049-recuperacionYPerfil.sql`.

## HU-12 — Panel de inicio por rol

`GET /api/inicio` requiere una sesión válida. El rol y el identificador se
obtienen de la cuenta autenticada. La petición carece de filtros. Si la sesión
es válida, devuelve `200` con `Cache-Control: private, no-store`.

| `rol` | Bloques de la respuesta |
| --- | --- |
| `AGREMIADO` | `cursos`, `sesiones`, `pagos`, `certificados` |
| `INSTRUCTOR` | `sesiones`, con `inscritos` y `participantes` por sesión |
| `ADMIN` | `cursos`, `inscripcionesHoy`, `pagos`, `sesiones` |

Cada bloque contiene `total` e `items`. El resumen devuelve hasta ocho filas
por bloque y hasta diez nombres por sesión. `inscripcionesHoy.total` cuenta
inscripciones y sus filas las agrupan por curso. Las fechas y horas de sesión
usan el calendario de Lima y los pagos se expresan en céntimos. Véase la
[especificación del panel](esp/sprints/acceso/hu-12/SPEC.md).

## HU-38 · Curso previo requerido

En la ficha del curso, el administrador selecciona **Curso previo requerido**
y pulsa **Guardar curso previo**. La opción **Ninguno** elimina el vínculo.
Se admiten cursos de otros instructores y un solo previo directo por curso.

| Método y ruta | Acceso | Contrato |
| --- | --- | --- |
| `GET /api/admin/cursos/:id/previo` | Administrador | Devuelve `{ previoId, disponibles }`. Cada opción incluye `id` y `titulo`. Se ofrecen cursos publicados o cerrados, excepto el propio. |
| `PUT /api/admin/cursos/:id/previo` | Administrador | Recibe y devuelve `{ previoId }` como cadena de dígitos o `null`. Se admite editar un borrador o un curso publicado. |
| `GET /api/cursos/:id/requisitos` | Agremiado | Incluye `previo` con `id`, `titulo` y `completado`, o `null` si el curso carece de previo. |

La gestión responde 403 a otros roles, 404 si falta el curso de destino y
409 si se intenta editar uno cerrado. Un previo inexistente, en borrador o
que forme un ciclo directo o indirecto produce `422 CURSO_PREVIO_INVALIDO`.
Los cambios de HU-38 y HU-44 comparten el bloqueo de escritura de la cadena.

La inscripción valida el previo del titular antes de reservar un cupo o
crear un pago. El error `409 CURSO_PREVIO_PENDIENTE` identifica el curso
que debe terminar. Las inscripciones vigentes conservan sus condiciones.
Se aplica el criterio académico de HU-44. Para los cursos históricos con
cierre colectivo se comprueba la constancia válida o retenida.

La migración `0057-previosCurso.sql` traslada los vínculos de HU-44 a
`previosCurso` y conserva la política de evaluación. Coordinar el cambio
con la actualización del backend porque la columna `previoId` pasa a la
nueva tabla. La demo conserva los vínculos en memoria hasta la recarga.
[Especificación de HU-38](esp/sprints/aprendizaje/hu-38/SPEC.md)

## HU-44 — Requisitos para completar un curso

| Método y ruta | Acceso | Contrato |
| --- | --- | --- |
| `GET /api/cursos/:id/requisitos/configuracion` | Instructor asignado | Política guardada, modalidad, PDF obligatorios, nota del examen oficial publicado, cursos previos disponibles, estado de edición, `previoId` y `previoAdministrado`. |
| `PUT /api/cursos/:id/requisitos/configuracion` | Instructor asignado | `porcentaje` entero de 1 a 90, `notaMinima` de 0 a 20 o `null` para prescindir del examen, `documentos` booleano y `previoId` de la misma oferta o `null`. |
| `GET /api/cursos/:id/requisitos` | Agremiado | Requisito de inscripción del titular, avance académico de su inscripción vigente y cursos siguientes publicados. |

Cuando `previoAdministrado` es verdadero, el instructor debe conservar
el `previoId` asignado por administración al editar la evaluación. Intentar
cambiarlo devuelve `409 PREVIO_ADMINISTRADO`. Al retirar el vínculo, el
instructor puede volver a elegir uno de su oferta.
La emisión usa los requisitos de la inscripción y mantiene la retención por
pago cuando corresponda. El curso anterior se considera completado por mérito
académico aunque su certificado esté retenido. El despliegue aplica primero la
migración `0050-requisitosCurso.sql`. [Especificación de HU-44](esp/sprints/aprendizaje/hu-44/SPEC.md)

## HU-45 · Trabajo final obligatorio

El instructor asignado activa **Trabajo final obligatorio** en **Configurar
requisitos**. La ficha del curso muestra el formulario de entrega al colegiado
y la lista de trabajos al instructor. Esta funcionalidad usa la API real,
igual que la configuración de HU-44.

`PUT /api/cursos/:id/requisitos/configuracion` acepta el campo opcional
`trabajo`. Por ejemplo, `{"plazo":"2035-08-12T18:30:00-05:00","notaMinima":14}`.
El plazo lleva zona horaria y la interfaz usa la hora de Lima. Omitir el
campo conserva la política anterior. El valor `null` desactiva el trabajo.
La primera entrega fija ambas condiciones y la consulta de configuración
devuelve `trabajoFijo: true`. El mínimo se aplica solo al trabajo.

| Método y ruta | Acceso | Contrato |
| --- | --- | --- |
| `GET /api/cursos/:id/trabajos` | Instructor asignado o titular con acceso | Devuelve `{ trabajo, entregas }`. La política incluye plazo, nota mínima y `vencido`, o es nula. El colegiado ve solo su entrega. El PDF se descarga por separado. |
| `POST /api/cursos/:id/trabajos` | Colegiado inscrito con acceso | Recibe `{ contenidoBase64 }` sin prefijo de URL. Devuelve 201 con `estado: ENTREGADO` y `entregadoEn`. |
| `GET /api/cursos/:id/trabajos/:usuarioId/pdf` | Titular o instructor asignado | Devuelve el PDF adjunto como `trabajo.pdf`. |
| `PUT /api/cursos/:id/trabajos/:usuarioId/calificacion` | Instructor asignado | Recibe `{ nota, comentario }`. Devuelve 200 con `estado: CALIFICADO` y `calificadoEn`. |

La API comprueba que el archivo sea un PDF legible sin contraseña con al
menos una página. El máximo es 5 MB (5 242 880 bytes antes de codificar).
Devuelve 413 por exceso de tamaño, 422 por formato o campos inválidos, 403
por falta de permiso y 409 por plazo vencido, entrega duplicada o calificación
ya registrada. Las respuestas son privadas y llevan `Cache-Control: private,
no-store`. La calificación admite de 0 a 20 con dos decimales y comentario
obligatorio de hasta 2000 caracteres. El instructor puede calificar una
entrega después de su vencimiento y antes del cierre.

El avance y la certificación muestran `TRABAJO` entre los pendientes hasta
alcanzar el mínimo. El cierre colectivo espera a que terminen las entregas
pendientes con plazo abierto y se califiquen los trabajos recibidos.
El instructor debe prever tiempo para la revisión dentro del plazo de cierre
de siete días de HU-20. El despliegue requiere la migración
`0058-trabajosCurso.sql`. [Especificación de HU-45](esp/sprints/aprendizaje/hu-45/SPEC.md)

## HU-42 — Convocatorias y pagos ante cancelaciones

La creación del curso acepta `cupoMinimo` y `fechaCorte` opcionales. Si se
omite el corte, se calcula tres días antes de la primera sesión programada
o del inicio previsto. Los grabados están exentos. El corte usa la fecha de
Lima y solo cuenta inscripciones confirmadas con acceso vigente.

| Método y ruta | Acceso | Resultado |
| --- | --- | --- |
| `GET /api/admin/cursos/:id/convocatoria` | Admin | Estado, inscritos confirmados, corte, motivo y versión. |
| `PUT /api/admin/cursos/:id/convocatoria` | Admin | Actualiza mínimo y corte con la versión vigente. |
| `POST /api/admin/cursos/:id/convocatoria/decidir` | Admin | `decision` y `version`. Postergar o cancelar exige `motivo`. |
| `GET /api/admin/convocatorias` | Admin | Avisos de corte y solicitudes de pagos cancelados. |
| `GET /api/cursos/:id/mi-convocatoria` | Titular | Estado, motivo, pagos confirmados y opciones para el titular. |
| `POST /api/pagos/:id/opcion-cancelacion` | Titular | `DEVOLUCION` o `TRASLADO` con `destinoId`. Registra una solicitud por pago. |
| `PATCH /api/admin/pagos/:id/opcion-cancelacion` | Admin | Marca `ATENDIDA` o `RECHAZADA` con una referencia o motivo en `resolucion`. |

El proceso periódico encola el aviso de corte. Las decisiones y sus mensajes
se guardan en la misma transacción. Las solicitudes conservan el pago de
origen para su atención administrativa. En destino se aplica primero la
migración `0051-convocatorias.sql`. [Especificación de HU-42](esp/sprints/programacion/hu-42/SPEC.md)

## HU-46 · Programas de especialización

La API real requiere la migración `0059-programas.sql`. Aplica las
[reglas v2](esp/sprints/programas/hu-46/SPEC.md) en la transacción de alta
y en la de emisión de cada aprobación, incluida la liberación por pago.

| Método y ruta | Permiso | Resultado |
| --- | --- | --- |
| `GET /api/admin/programas` | ADMIN | Lista de programas con id, nombre, horasMinimas y títulos de los cursos. |
| `POST /api/admin/programas` | ADMIN | Recibe nombre, horasMinimas y cursos (identificadores de texto). Responde 201 con el id. |
| `GET /api/mis-programas/certificados` | AGREMIADO | Certificados vigentes propios con codigo, nombre del programa, horasLectivas y nota promedio. |
| `GET /api/certificados/:codigo` | Público | Para el tipo PROGRAMA, curso contiene el nombre del programa. Se conservan los campos de estado, titular, horas y emisión. |
| `GET /api/certificados/:codigo/documento` | Titular o ADMIN | Añade cursos con titulo y horasLectivas, fechas y nota promedio. |
| `GET /api/certificados/:codigo/archivo` | Titular o ADMIN | Genera el PDF desde los datos guardados, con QR a /verificar/:codigo. |

Ejemplo de alta con dos cursos de aprobación de 30 horas cada uno.

```json
{ "nombre": "Didáctica de las ciencias", "horasMinimas": 60, "cursos": ["12", "34"] }
```

El nombre es único sin distinguir mayúsculas (409). El mínimo debe ser positivo
y alcanzable con los cursos seleccionados. Se admiten entre 2 y 100 cursos
distintos de aprobación por solicitud. La validación devuelve 422 ante datos
inválidos y el control de roles devuelve 403 para usuarios sin permiso.

Cada certificado vigente de curso aporta sus horas y su nota acreditadas.
La última aprobación debe emitirse como máximo en el aniversario del primer
inicio, en fechas de Lima. Si la instantánea carece de inicio se usa la fecha
del curso y, si falta, la inscripción. La corrección del nombre reemplaza el
certificado de programa vigente y la anulación de una aprobación lo invalida.
Las operaciones de corrección y anulación se hacen sobre certificados de curso.
Los documentos del programa tienen código propio con prefijo `CPPP-P-`, llevan
la marca de demostración y quedan fuera del total de horas de HU-34.

## HU-48 · Cupones y paquetes de cursos

[Reglas y alcance](esp/sprints/promociones/hu-48/SPEC.md). Requiere la
migración `0060-promociones.sql`. Los importes de la API son enteros en
céntimos de PEN. El administrador gestiona las promociones en Cursos.

| Ruta | Permiso | Contrato |
| --- | --- | --- |
| `POST /api/admin/cupones` | ADMIN | Recibe codigo, descuentoCentimos, usos y vence. Devuelve 201 con codigo. |
| `GET /api/admin/cupones` | ADMIN | Devuelve código, descuento, fecha y usos disponibles. |
| `POST /api/pagos/:id/cupon` | AGREMIADO titular | Recibe codigo y devuelve importeCentimos actualizado. |
| `POST /api/admin/paquetes` | ADMIN | Recibe nombre, precioCentimos y cursos. Devuelve 201 con id. |
| `GET /api/paquetes` | ADMIN o AGREMIADO | Lista id, nombre, precioCentimos y títulos de cursos publicados de pago previo. |
| `POST /api/paquetes/:id/comprar` | AGREMIADO | Cuerpo vacío. Devuelve cursoId para abrir la pantalla de pago y pagoId compartido. |

### Cupón

Ejemplo de creación para descontar S/ 10.50 en hasta 20 órdenes.

```json
{ "codigo": "DOCENTE-10", "descuentoCentimos": 1050, "usos": 20, "vence": "2027-03-31" }
```

El código admite hasta 40 letras sin tildes, dígitos o guiones y se compara
en mayúsculas. La vigencia incluye el último día en Lima. Solo se aplica
un cupón por orden pendiente y exigible, antes de la primera operación.
El uso se consume al aplicar el descuento y se conserva si la reserva vence.
La repetición del mismo código en esa orden devuelve el importe ya calculado.
Un código inexistente devuelve 404, vencido o agotado devuelve 409 y un
descuento que no deje saldo positivo devuelve 422. Las comisiones se calculan
sobre el importe descontado. El cliente debe volver a consultar la orden
para obtener la nueva cotización.

### Paquete

Ejemplo de alta con dos identificadores de cursos distintos.

```json
{ "nombre": "Didáctica y evaluación", "precioCentimos": 15000, "cursos": ["12", "34"] }
```

El paquete admite de 2 a 100 cursos. Al comprar se bloquean los cursos por
id, se validan las condiciones de inscripción de cada uno y se reserva el
conjunto con el menor plazo. Si falla una reserva, se revierte todo el
conjunto. Repetir la compra mientras la reserva sigue vigente devuelve la
misma orden. Cada curso comparte el mismo pagoId y el importe de la orden.
Para calcular el total se cuenta cada orden una sola vez.

`GET /api/pagos/:id` incluye cupon, descuentoCentimos y paquete (nombre y
cursos), nulos cuando no corresponden. Solo una confirmación con todas las
reservas vigentes habilita el acceso a todos los cursos y sus sesiones. Un
abono tardío se registra para conciliación sin activar matrículas parciales.

## HU-25 · Foro de preguntas por sesión

La ficha privada del curso abre el hilo de cada sesión programada bajo demanda.
Requiere la API real y la migración `0061-foroSesion.sql`. Las respuestas HTTP
llevan `Cache-Control: private, no-store`.

| Ruta | Permisos y resultado |
| --- | --- |
| `GET /api/sesiones/:id/foro` | Colegiado con acceso vigente al curso, instructor asignado o administrador. Devuelve `{ items, siguiente, puedePublicar, puedeEliminar }`. El parámetro `limite` admite de 1 a 50 mensajes y vale 15 por defecto. Para continuar, pasar `siguiente` como `antesDe` hasta recibir un cursor nulo. |
| `POST /api/sesiones/:id/foro` | Colegiado con acceso vigente o instructor asignado. Recibe `{ texto }` para preguntar o `{ texto, preguntaId }` para responder. Devuelve 201 con `{ id }`. El servidor fija autor y fecha. Ante una interrupción, consultar el hilo antes de repetir la publicación para evitar duplicados. |
| `DELETE /api/sesiones/:id/foro/:mensajeId` | Solo administrador. Devuelve 204 y retira el texto tanto del listado como de las citas. Conserva las respuestas independientes. |

Cada elemento incluye `id`, `sesionId`, `autor` (nombre), `creadoEn` (fecha ISO),
`texto`, `preguntaId` y `pregunta` (texto citado). Los identificadores son
cadenas. El orden es por identificador descendente. En una pregunta los dos
últimos campos son nulos. En una respuesta a una pregunta eliminada solo
se anula la cita.

Una solicitud sin autenticar recibe 401. La falta de acceso devuelve 403.
Un mensaje inexistente, retirado o ajeno a la sesión devuelve 404, al igual
que intentar responder a otra respuesta. Publicar fuera de una sesión
programada de un curso publicado con convocatoria vigente devuelve 409.
Los campos inválidos o adicionales devuelven 422. Se admiten de 1 a 2000
caracteres de texto plano tras recortar espacios exteriores.

[Especificación de HU-25](esp/sprints/aprendizaje/hu-25/SPEC.md)
