# Contrato que el frontend espera del backend (diseño de diciembre de 2026)

Las pantallas ya están hechas y funcionan con la simulación (MSW, `VITE_USE_MOCKS=true`).
La simulación de cada punto está en `frontend/src/mocks/` y sirve como referencia ejecutable.

## Cómo se activa con la API real

Varios esquemas del backend son estrictos y responden 422 ante un campo desconocido. Por eso las
historias sin contrato quedan ocultas hasta que el backend las implemente. Al integrar cada una se
define su variable al compilar el frontend:

| Historia | Variable | Qué muestra |
| --- | --- | --- |
| HU-59 | `VITE_DATOS_ACADEMICOS=true` (predeterminado) | Datos académicos en registro, perfil, inscritos, reportes y la pantalla de inscritos del curso |
| HU-60 | `VITE_PLAZO_PAGO=true` (predeterminado) | Límite de pago en el alta y la edición, y reapertura |
| HU-61 | `VITE_CONSTANCIAS_DNI=true` (predeterminado) | Pestaña «Por DNI» en la consulta de constancias |
| Rediseño | `VITE_QUITAR_MATERIAL=true` | Botón «Quitar» en «Material del curso» del instructor |

Todas las respuestas de error usan `{ code, message, fields? }`.

## HU-59 · Datos académicos (SCRUM-267)

Integración de SCRUM-240 disponible con la migración `0064-datosAcademicos.sql`.
Activada por defecto. Si el frontend apunta a un backend anterior, usar
`VITE_DATOS_ACADEMICOS=false` para conservar el formulario previo.
La lista de grados sigue pendiente de confirmación del CPPP.

Campos: `gradoAcademico` (`BACHILLER`, `LICENCIATURA`, `MAESTRIA`, `DOCTORADO`), `especialidad` (1 a 100 caracteres), `tieneTitulo` (booleano) y
`numeroTitulo` (hasta 30; obligatorio si `tieneTitulo`, y no se envía si es falso).

| Método y ruta | Permiso | Cambio |
| --- | --- | --- |
| `POST /auth/registro` y `POST /auth/google/registrar` | Pública o intento Google válido | Ambos formularios exigen la formación. La API admite la omisión del bloque completo para clientes anteriores |
| `GET /perfil` | Sesión | Devuelve los cuatro campos del agremiado |
| `PATCH /perfil/academico` | `AGREMIADO` | Cuerpo con los cuatro campos. 403 otro rol; 422 con `fields` |
| `GET /clases/:id/inscritos` | `ADMIN` | Cada persona agrega `gradoAcademico` y `especialidad` (o `null`) |
| Filas de reportes | `ADMIN` | Agregan `gradoAcademico` y `especialidad` |
| `GET /cursos/:id/inscritos` | `ADMIN` o instructor asignado | Ruta nueva, descrita abajo |

```json
{
  "curso": { "id": "…", "titulo": "Evaluación formativa en el aula" },
  "inscritos": [
    { "id": "…", "nombre": "…", "especialidad": "Matemática", "gradoAcademico": "BACHILLER", "pago": "PENDIENTE" }
  ]
}
```

`pago`: `CONFIRMADO`, `PENDIENTE`, `EN_REVISION` o `NO_REQUIERE`. Errores: 401, 403, 404.

## HU-60 · Fecha límite de pago (SCRUM-270)

Solo aplica a cursos con pago previo que no son grabados.
`POST /cursos` acepta `limitePago` opcional, con fecha futura y zona horaria.
El alta sugiere dos horas antes de la hora prevista en la fecha de inicio, en hora de Lima.
En la edición la sugerencia usa la primera sesión programada. El administrador puede
cambiar el valor o quitarlo antes del cierre. Ver [API](../API.md#hu-60--plazo-de-pago-y-reapertura).

`GET /cursos` y `GET /cursos/:id` agregan:

```json
{ "plazoPago": { "limite": "2026-11-16T12:00:00Z", "cerrado": false, "cupoLiberado": false } }
```

`plazoPago` es `null` sin fecha límite. `cupoLiberado` se refiere a quien consulta.

| Método y ruta | Permiso | Cuerpo | Errores |
| --- | --- | --- | --- |
| `PUT /cursos/:id/plazo-pago` | `ADMIN` | `{ "limite": "<ISO con zona>" \| null }` | 422 `fields.limite` si no es futura; 409 `CURSO_CERRADO`, `CURSO_GRABADO`, `SIN_PAGO_PREVIO`, `PAGO_CERRADO` |
| `POST /cursos/:id/reabrir-pago` | `ADMIN` | `{ "limite": "<ISO>", "cuposAdicionales": 0–1000 }` | 422 `fields.limite` o `fields.cuposAdicionales`; 409 `PAGO_NO_CERRADO`, `CURSO_CERRADO` |

Ambas devuelven el curso actualizado.

Reglas:

- La orden vence en el momento que llegue primero: el plazo desde la inscripción o la fecha límite.
- Al vencer se libera el cupo de quien no pagó. Una transferencia declarada a tiempo conserva el cupo mientras se revisa (`miInscripcion.transferenciaEnRevision`).
- Con el pago cerrado, `POST /cursos/:id/inscribirme` responde 409 `PAGO_CERRADO`.
- Al reabrir, quien perdió el cupo puede inscribirse otra vez y recibe una orden nueva.
- Al aprobar una transferencia válida se habilita el acceso y se encola el correo de confirmación de inscripción.

## HU-61 · Constancias por DNI (SCRUM-279)

Integración de SCRUM-276 disponible sin migraciones adicionales. Con una API anterior,
usar `VITE_CONSTANCIAS_DNI=false` para conservar solo la consulta por código.
Ver [API](../API.md#hu-61--consulta-pública-de-constancias-por-dni).

`POST /publico/constancias/consulta`, pública. Va por POST para que el DNI no quede en
direcciones ni registros de acceso.

```json
{ "dni": "45871234", "primerApellido": "Ccahuana" }
```

```json
{
  "nombre": "Rosa Elena Ccahuana Palomino",
  "dniEnmascarado": "****1234",
  "constancias": [
    { "codigo": "CPPP-7K4M-Q9X2", "curso": "Liderazgo pedagógico", "horasLectivas": 24, "emitidoEn": "2026-10-05T15:00:00Z", "estado": "VALIDO" }
  ]
}
```

- `estado`: `VALIDO`, `ANULADO` o `REEMPLAZADO`.
- El apellido se compara sin distinguir mayúsculas ni tildes.
- 404 `CONSTANCIAS_NO_ENCONTRADAS`, idéntico si el DNI no existe, el apellido no coincide o no hay emisiones.
- 429 `DEMASIADAS_CONSULTAS` con `Retry-After`. Cinco peticiones por minuto, incluidos los aciertos.
  El servidor limita por IP y la simulación por instancia.
- 422 `fields.dni` o `fields.primerApellido`.

## Quitar material · `DELETE /cursos/:id/modulos/:moduloId/materiales/:materialId`

El backend solo tiene el alta (`POST`) y la descarga. Respuesta 204. Permiso: instructor asignado y
`ADMIN` (la edición del curso del administrador ya llama a esta ruta). Errores: 401, 403, 404.

## Contraseña temporal

La sesión (`POST /auth/login` y `GET /auth/me`) agrega `usuario.debeCambiarContrasena: true` cuando la
cuenta usa una contraseña temporal. Sin ese campo la pantalla no aparece, así que no necesita variable.

`POST /auth/contrasena-temporal` con sesión, cuerpo `{ "password": "<8 a 72 caracteres>" }`, respuesta
204 y la sesión sigue vigente. Errores: 401, 409 `SIN_CONTRASENA_TEMPORAL`, 422 si es corta o igual a
la temporal.

## Diseño que necesita datos que la API aún no entrega

| Pantalla | Falta en la API |
| --- | --- |
| Reportes · Inscritos y Pagos | Estado «En revisión» y medio de pago por participante |
| Reportes · Certificados | Código, fecha de emisión y estado «Anulado» por participante |
| Material del curso | Tamaño del PDF |

## Inicio por rol · `GET /inicio` (campos nuevos, todos opcionales)

Sin ellos la pantalla funciona y omite ese dato.

| Dónde | Campo |
| --- | --- |
| Agremiado, `cursos.items` | `modalidad`; `avance: { tipo: "ACTIVIDADES" \| "SESIONES", completadas, total }` |
| `sesiones.items` | `modalidad` (`PRESENCIAL`, `VIRTUAL`, `AMBAS`); `inscritos`; `cupos` |
| `pagos.items` | `venceEn` |
| `certificados.items` | `tipo` (`PARTICIPACION`, `APROBACION`) |
| Instructor, `sesiones.items` | `asistentes: [{ nombre, especialidad?, presente }]` (hasta 10) |
| Instructor, raíz | `grabados: [{ cursoId, titulo, inscritos }]` |
| Administrador, raíz | `cursosSinCupoMinimo: [{ cursoId, titulo, inscritos, minimo }]` |

## Rediseño: correos con error y contraseña temporal

| Variable del frontend | Activa |
|---|---|
| `VITE_CONTRASENA_TEMPORAL` | El alta de usuario pide «Contraseña temporal» y avisa que se cambia en el primer ingreso |
| `VITE_REINTENTO_CORREO` | Botón «Reintentar» en los correos fallidos |

- `GET /api/admin/notificaciones/correo` (ADMIN): cada elemento de `items` agrega `destinatario` (texto, correo del aviso). El frontend lo muestra solo si llega.
- `POST /api/admin/notificaciones/correo/:id/reintentar` (ADMIN), sin cuerpo: `202` y el aviso vuelve a `PENDIENTE`. `404 AVISO_NO_EXISTE`; `409 AVISO_NO_REINTENTABLE` si no está `FALLIDO`. Un aviso `INCIERTO` no se reintenta, para no duplicar correos.

### Diseño que la API actual no permite

| Pantalla del Figma | Qué falta en la API | Cómo quedó el frontend |
|---|---|---|
| Postergar curso: «Nueva fecha de inicio» | La decisión solo recibe `decision`, `version` y `motivo` | Pide el motivo; las fechas nuevas se programan como sesiones |
| Convocatoria: «N inscritos ya pagaron» | La convocatoria no entrega ese conteo | Muestra las inscripciones confirmadas |
| Lecciones: «Editar», «Quitar» y arrastrar | No hay rutas para editar o borrar una lección | Orden con «Subir» y «Bajar», y PDF por lección |
| Requisitos: nombrar documentos en el mismo formulario | Los documentos salen del contenido del curso | Lista los PDF preparados y enlaza a su gestión |

### Reverso del certificado

`GET` del documento del certificado (la ruta que hoy alimenta `/certificados/:codigo`): agregar `temario`, lista opcional de `{ titulo, expositor, horas }`. Si llega, la página muestra el reverso del Figma 5.1 (tabla de temario y total). Mientras falte, solo se ve el anverso. El PDF que descarga el backend debe reflejar el mismo diseño.

Pendientes del CPPP para el certificado oficial: logo de la GEREDU, números de resolución (RVM, directiva y resolución gerencial), firmas autorizadas y si las horas son lectivas o cronológicas (el Figma dice 32 h cronológicas; el curso tiene 24 h).
