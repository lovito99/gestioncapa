# HU-50: registrarme con mi DNI

## Alcance y comportamiento

Desde el enlace «Crear cuenta» del login, un docente registra DNI de ocho
dígitos, nombres, apellidos, correo, celular y contraseña de al menos ocho
caracteres. Debe aceptar los términos y consentir el tratamiento de sus datos
personales. El servidor crea una cuenta de agremiado (`AGREMIADO` en la sesión,
`agremiado` en SQL) y devuelve una sesión JWT vigente.

No exige símbolos ni comprueba habilitación en el padrón. HU-33 y el docente
externo de HU-43 corresponden al Sprint 3, fuera de esta historia. La cuenta
local no constituye evidencia de habilitación profesional.

- DNI y celular usan teclado numérico; el formulario se prueba a 360 px.
- Celular: nueve dígitos y empieza con 9. Nombres y apellidos: hasta 80 cada uno;
  correo: hasta 180. Contraseña: mínimo 8 caracteres y máximo 72 bytes UTF-8,
  para evitar el truncado silencioso de bcrypt.
- El nombre completo conserva nombres y apellidos, incluyendo el espacio entre ambos.
- Los errores se muestran en español junto a cada campo y conservan el formulario.
- Cada casilla tiene un enlace independiente al texto de la revisión mostrada.
  La lectura se abre en otra pestaña y no marca ninguna casilla.
- DNI o correo existentes, incluidos roles distintos o cuentas inactivas,
  responden con el mismo aviso de cuenta existente. No informa cuál coincidió.
- «Recuperar mi contraseña» abre `/recuperar`, que ofrece ayuda por el canal
  institucional. La recuperación automática por correo pertenece a RF-02 y sigue
  pendiente; no se simula un correo enviado ni un cambio de contraseña.

## Contrato

`POST /api/auth/registro` es público. Ejemplo de alta con [datos académicos de HU-59](../API.md#hu-59--datos-académicos).

```json
{
  "dni": "12345678",
  "nombres": "Nombre",
  "apellidos": "Apellido",
  "email": "docente@example.com",
  "celular": "987654321",
  "password": "abcdefgh",
  "gradoAcademico": "LICENCIATURA",
  "especialidad": "Educación primaria",
  "tieneTitulo": true,
  "numeroTitulo": "001-P",
  "aceptaPrivacidad": true,
  "aceptaTerminos": true,
  "revisionLegal": "57c54000-0000-4000-8000-000000000001"
}
```

- `201`: `{ token, user, usuario }`, con `usuario.id` texto, `rol: AGREMIADO`
  y `cargo: Agremiado`; mismo contrato de sesión que el login.
- `409 CUENTA_YA_REGISTRADA`: sin token; permite acceder a recuperación asistida.
- `422 VALIDACION`: mensajes por campo en `fields`, sin persistir la entrada.
- `429 LIMITE_REGISTROS`: más de diez intentos válidos por dirección en 60 segundos;
  incluye `Retry-After`. Redis comparte el contador entre instancias de la misma
  base. No se confía en una cabecera enviada por el cliente para definir la IP.

No acepta `rol`, `organizationId` ni atributos adicionales. El correo se normaliza
a minúsculas. No devuelve DNI, celular, consentimiento ni hash en la sesión.

## Persistencia, privacidad y migración

`0011-registroDocente.sql` añade nombres, apellidos, celular e índices únicos de
DNI y correo normalizado. Amplía el nombre completo a 161 caracteres sin modificar
migraciones anteriores. Un índice resuelve los registros simultáneos; no basta
una consulta previa de existencia.

La contraseña se guarda con bcrypt (costo 12). La creación de usuario y su fila en
`auditoriaRegistro` ocurren en la misma transacción: si falla la auditoría, no
queda una cuenta creada. La auditoría registra usuario, acción, fecha del servidor,
aceptación y referencia del aviso; no copia DNI, teléfono ni contraseña. La fecha
se guarda como `timestamptz`. Las auditorías históricas conservan su referencia
externa. Las altas nuevas enlazan `/api/legal/versiones/:revision` al paquete
inmutable mostrado y registran su aceptación en la misma transacción. Los datos
demo son simulaciones, sin validez institucional.

Antes de desplegar, aplicar las migraciones con el flujo habitual. Si existen
DNI repetidos o correos que coinciden al pasar a minúsculas, el índice detiene la
migración. No se eliminan ni fusionan identidades automáticamente: el administrador
debe revisar los datos y resolver la colisión antes de reintentar. Los usuarios
anteriores pueden conservar `nombres`, `apellidos` y `celular` nulos.

## Verificación

- Integración: alta, sesión real, bcrypt, auditoría, duplicados, validaciones,
  concurrencia, rollback si falla auditoría y límite de altas.
- E2E demo y real: entrada desde login, errores sin pérdida de valores, registro,
  sesión iniciada, duplicado y acceso a ayuda; controles numéricos y ancho de 360 px.
- Las identidades de prueba de historial usan DNI distintos para respetar la
  nueva unicidad sin quitar sus comprobaciones de privacidad.
- Builds y operaciones Git se ejecutan manualmente por el usuario.


Verificación de esta entrega (07/11/2026): tipos de backend, frontend y E2E;
256 pruebas unitarias backend, 55 frontend y 3 del servidor frontend; suite de
220 pruebas de integración y seis pruebas específicas de registro (incluido el
límite añadido después); 23 E2E reales y dos recorridos demo de HU-50 aprobados.
El lint no presenta errores y mantiene dos advertencias preexistentes ajenas a
HU-50. Se comprobó además que exigir nueve caracteres en vez de ocho hace fallar
la prueba válida; el código original se restauró. `git diff --check` sin errores.
Build y migración del entorno de entrega pendientes de ejecución manual.

## HU-57 · Ampliación del contrato legal

Las cifras anteriores son históricas de HU-50. El formulario compartido clásico/Google
ahora muestra dos decisiones desmarcadas y obtiene el paquete legal vigente.
Debe enviar `aceptaTerminos:true`, `aceptaPrivacidad:true` y `revisionLegal` UUID v4;
omitirlos no crea cuenta. La revisión se comprueba dentro de la transacción de
cuenta, auditoría, aceptación y vínculo Google. Ante 409 `VERSION_LEGAL_CAMBIO`
se conservan los datos escritos y se vuelve a solicitar aceptación del texto nuevo.

El pie y los detalles público y privado del curso enlazan a los textos vigentes
en `/terminos` y `/privacidad`. Al pasar de un texto a otro desde la lectura se
conserva la revisión mostrada mediante `?revision=<UUID v4>`. Una revisión
vacía, repetida o mal formada muestra un error sin sustituir el texto por el vigente.
Una cuenta histórica sin aceptación nueva, o con revisión sustituida, pasa por
`/aceptar-condiciones`. Leer o cerrar sesión no acepta ni elimina datos. El guard
backend aplica a AGREMIADO e INSTRUCTOR incluso con sesiones abiertas. ADMIN queda fuera.
La renovación conserva el destino privado en el estado de navegación, incluidos
perfil y marcación por QR. El token del QR no se añade a la URL de aceptación.

La auditoría anterior conserva sus filas. Nuevas altas referencian el archivo legal
por revisión, y `aceptacionesLegales` conserva la primera hora del servidor en Lima.
No se usa localStorage/JWT como fuente de verdad del backend. El modo demo almacena
solo sus textos e identidades sintéticas para permitir lectura en otra pestaña;
sus fixtures iniciales incluyen historial ficticio y jamás hacen backfill en la BD real.

[Plan y estado de verificación HU-57](sprints/acceso/hu-57/todo.md). Integración,
E2E, revisión visual, migración/publicación y build quedan para ejecución manual.
El borrador solicitado sigue sin aprobación institucional y no se activa.
