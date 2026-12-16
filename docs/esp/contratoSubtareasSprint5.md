# Contrato que el frontend espera del backend: subtareas del Sprint 5

Las pantallas funcionan con la simulación (MSW, `VITE_USE_MOCKS=true`). Con la API real quedan
ocultas hasta que el backend implemente cada historia y se compile el frontend con su variable.
La simulación (`frontend/src/mocks/`) es la referencia ejecutable y los tipos están en
`frontend/src/servicios/`. Rutas bajo `/api`; errores `{ code, message, fields? }`.

No hay pantallas en el Figma (copia del 05/12) para la mayoría de estas historias: se usó el estilo
actual de la aplicación y falta validarlo.

| Historia | Subtarea | Variable |
| --- | --- | --- |
| HU-27 Buscar colegiados | SCRUM-295 | `VITE_BUSCADOR_DNI` |
| HU-30 Intento adicional | SCRUM-310 | `VITE_INTENTO_ADICIONAL` |
| HU-25 Foro por sesión | SCRUM-319 | `VITE_FORO` |
| HU-45 Trabajos | SCRUM-313 | `VITE_TRABAJOS` |
| HU-31 Avisos | SCRUM-298 | `VITE_AVISOS` |
| HU-21 Sedes | SCRUM-283 | `VITE_SEDES` |
| HU-24 Cancelar y reprogramar | SCRUM-286 | `VITE_CANCELAR_SESION` (solo el motivo) |
| HU-38 Curso previo | SCRUM-289 | `VITE_CURSO_PREVIO` |
| HU-15 Categorías y etiquetas | SCRUM-292 | `VITE_CATEGORIAS` |
| HU-33 Verificación del padrón | SCRUM-304 | `VITE_VERIFICACION_PADRON` |
| HU-48 Cupones y paquetes | SCRUM-307 | `VITE_CUPONES` |
| HU-46 Programas | SCRUM-316 | `VITE_PROGRAMAS` |

## Rutas

| Historia | Método y ruta | Permiso | Cuerpo | Errores propios |
| --- | --- | --- | --- | --- |
| HU-27 | `GET /usuarios?buscar=` | `ADMIN` | — | Busca también por DNI; cada persona agrega `habilitado` (booleano o `null`) |
| HU-30 | `GET /cursos/:id/intentos-adicionales` | `ADMIN`, instructor | — | — |
| HU-30 | `POST /cursos/:id/intentos-adicionales` | `ADMIN`, instructor | `evaluacionId, agremiadoId, motivo` | 409 `TIENE_INTENTOS` |
| HU-25 | `GET, POST /cursos/:id/sesiones/:sesionId/preguntas` | Inscritos, instructor, `ADMIN` | `texto` | 403 `NO_INSCRITO` |
| HU-25 | `POST …/preguntas/:preguntaId/respuestas` | Igual | `texto` | 404 |
| HU-25 | `DELETE …/preguntas/:mensajeId` | `ADMIN` | — | Pregunta o respuesta |
| HU-45 | `GET, PUT /cursos/:id/trabajo` | Sesión; `PUT` instructor o `ADMIN` | `descripcion, obligatorio, limite` | — |
| HU-45 | `POST /cursos/:id/trabajo/entregas` | `AGREMIADO` | `archivo, contenidoBase64` | `PLAZO_VENCIDO`, `FORMATO_NO_PERMITIDO`, `ARCHIVO_MUY_GRANDE` (5 MB), `YA_CALIFICADO` |
| HU-45 | `PUT …/entregas/:entregaId/calificacion` | Instructor, `ADMIN` | `nota` (0–20), `comentario` | 404 |
| HU-31 | `GET /avisos`, `POST /avisos/:id/leer` | Sesión | — | `ruta` es una ruta interna del frontend |
| HU-21 | `GET, POST /sedes`, `PUT /sedes/:id` | `ADMIN` (lectura: sesión) | `nombre, provincia, activa` | 409 `SEDE_DUPLICADA`, `SEDE_CON_SESIONES` |
| HU-21 | Reportes | `ADMIN` | filtro `sedeId` | — |
| HU-24 | `POST /clases/:id/cancelar` | Como hoy | `motivo` (nuevo, opcional) | Hoy el backend lo ignora |
| HU-38 | `PUT /cursos/:id/curso-previo` | `ADMIN` | `cursoPrevioId` o `null` | 409 `CADENA_CIRCULAR` |
| HU-38 | `GET /cursos/:id` agrega `cursoPrevio: { id, titulo, cumplido }`; inscribirse responde 409 `CURSO_PREVIO_PENDIENTE` | | | |
| HU-15 | `GET, POST /categorias`, `DELETE /categorias/:id` | `ADMIN` (lectura: sesión) | `nombre, tipo` | 409 `CATEGORIA_DUPLICADA`, `CATEGORIA_EN_USO` |
| HU-15 | `GET, PUT /cursos/:id/etiquetas` | `PUT` `ADMIN` | `etiquetaIds` | — |
| HU-15 | `GET /catalogo/cursos/pagina` | Sesión | filtro nuevo `etiqueta` (id; solo se envía con `VITE_CATEGORIAS`) | — |
| HU-45 | `GET /cursos/:id/trabajo/entregas/:entregaId/archivo` | Instructor, `ADMIN` o quien entregó | — | PDF; 404 |
| HU-33 | `POST /cursos/:id/inscribirme` | `AGREMIADO` | como hoy | 403 `NO_HABILITADO`; puede responder `estado: "PENDIENTE_VERIFICACION"` (también en historial) |
| HU-33 | `GET /verificaciones`, `POST /verificaciones/:id/resolver` | `ADMIN` | `resultado` | 404 |
| HU-48 | `GET, POST /cupones`, `GET, POST /paquetes` | `ADMIN` (paquetes: lectura con sesión) | ver tipos | 409 `CUPON_DUPLICADO` |
| HU-48 | `POST /pagos/:id/cupon` | `AGREMIADO` | `codigo` | `CUPON_NO_EXISTE`, `CUPON_VENCIDO`, `CUPON_AGOTADO`, `CUPON_YA_APLICADO` |
| HU-48 | `POST /paquetes/:id/comprar` | `AGREMIADO` | — | 409 `YA_INSCRITO` |
| HU-46 | `GET, POST /programas` | `ADMIN` crea; `AGREMIADO` ve su avance | `nombre, horasMinimas, cursoIds` | — |
| HU-46 | `GET /programas/:id/certificado` | `AGREMIADO` | — | PDF; 409 `PROGRAMA_INCOMPLETO` |

## Pendiente de decidir con el backend

- Paquetes: la simulación inscribe sin generar la orden de pago por el precio del paquete.
- Programas: faltan el código y QR propios, la nota promedio y el plazo de 12 meses (reglas v2 de HU-46).
- Intentos adicionales y trabajos obligatorios deben reflejarse en la evaluación y los requisitos del curso.
