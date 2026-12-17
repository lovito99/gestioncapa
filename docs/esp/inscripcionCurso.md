# HU-16: inscripción en línea del colegiado

## Alcance

El colegiado autenticado puede inscribirse desde el detalle de un curso publicado
de su organización. La API exige el rol `AGREMIADO`.
El plazo de [HU-65](sprints/inscripciones/hu-65/SPEC.md) rige las altas nuevas.
Tras el cierre, el detalle muestra el contacto del instructor y deshabilita
«Inscribirme». El instructor asignado o el administrador puede registrar un
alta tardía por DNI con motivo.
La habilitación de HU-33 se comprueba antes de crear una nueva reserva
o confirmar el acceso. El pago se confirma en HU-32.

| Situación | Resultado |
|---|---|
| Curso gratuito y con cupos | Inscripción confirmada, estado `EN_CURSO`, visible en «Mis cursos» |
| Curso con costo y con cupos | Reserva `PENDIENTE_PAGO`, visible en «Mis cursos», sin mostrarse como confirmada |
| Ya inscrito | Una sola fila y respuesta con el estado guardado; no vuelve a descontar una vacante |
| Sin cupos | `409 SIN_CUPOS`, mensaje claro y botón deshabilitado cuando el detalle ya conoce la disponibilidad |
| Borrador | `409 CURSO_NO_PUBLICADO`; no permite inscribirse |
| Curso de otra organización u otro rol | `403`; sin cambios de datos |

La reserva pendiente consume una vacante hasta su confirmación o vencimiento
según las reglas de HU-53 y HU-60. Los intentos repetidos
conservan el estado persistido aunque el precio cambie después. No se aceptan
estados de pago enviados por el cliente como confirmación.

## Contrato y concurrencia

`POST /api/cursos/:id/inscribirme` devuelve:

```json
{ "cursoId": "12", "estado": "PENDIENTE_PAGO", "yaInscrito": false }
```

Para curso gratuito, `estado` es `EN_CURSO`; para inscripción ya terminada sigue
siendo `TERMINADO`. La primera inscripción devuelve `201`, la repetida `200`.

La escritura conserva el bloqueo de la fila del curso (`FOR UPDATE`) y la clave
primaria compuesta por curso/usuario. Así se serializa la última vacante y no se
crean duplicados entre solicitudes concurrentes. Se comprueban publicación,
organización, rol y usuario activo en el servidor.

El detalle autenticado expone `estadoInscripcion`; el historial incluye el estado
y `pagoPendiente`. El catálogo público mantiene su lista explícita de campos y
no publica el estado de un usuario. La UI invalida detalle, catálogo, historial
y clases tras inscribirse; «Mis cursos», historial y PDF distinguen lo pendiente.

Para cursos gratuitos se conserva la inscripción automática en sus sesiones
programadas existentes. Una reserva pendiente de pago no realiza ese paso.
No se cambia el contrato de la inscripción manual por administrador/coordinador
en sesiones (HU-06); continúa disponible y se verifica con sus pruebas existentes.

## Migración y compatibilidad

`0012-inscripcionPendiente.sql` incorpora `PENDIENTE_PAGO` a los estados permitidos
y mantiene la fecha de finalización nula hasta que la inscripción sea terminada.
No cambia migraciones anteriores ni reclasifica inscripciones históricas por el
precio actual. Tampoco confirma reservas automáticamente mientras HU-32 no exista.

MSW conserva el estado de las nuevas inscripciones en memoria y lo reutiliza al
repetir la solicitud; no lo recalcula por el costo actual. Los datos históricos
de demostración mantienen sus estados de ejemplo.

## Verificación

- Integración: gratuita confirmada, duplicado idempotente, borradores, aislamiento,
  última plaza concurrente, reserva pagada y estado devuelto por detalle/historial.
- El curso gratuito aparece en «Mis cursos» dentro del recorrido del catálogo.
- E2E demo y real a 360 px: reserva pendiente, mensaje sin confirmación y estado
  consistente entre detalle y «Mis cursos»; la prueba real comprueba la recarga.
- Regresión de la inscripción manual de HU-06, historial y sesión.
- Build, migraciones del entorno de entrega y operaciones Git son manuales.


Verificación de esta entrega (07/11/2026): tipos de backend, frontend y E2E;
256 pruebas unitarias backend, 55 frontend y 3 del servidor frontend; 224 pruebas
de integración; nueve casos del catálogo con las comprobaciones finales de PDF
y conservación del estado; 24 E2E reales en una ejecución completa aprobada y
seis recorridos demo afectados aprobados. El ayudante del historial ahora compara
el nombre de cada entorno y el mismo DNI enmascarado, en lugar de un texto antiguo.
El lint mantiene dos advertencias preexistentes, sin errores nuevos.

Se comprobó mediante una mutación que confirmar un curso con costo rompe la
prueba de HU-16; se restauró el código original. `git diff --check` sin errores.
Para la entrega, el usuario aplica `npm run migrate` en su entorno y ejecuta
`npm run build` manualmente. No se ejecutaron builds ni escrituras de Git.

# HU-33 · Verificación del padrón

[Historia y criterios](sprints/inscripciones/hu-33/SPEC.md) ·
[Plan](sprints/inscripciones/hu-33/plan.md) ·
[Seguimiento](sprints/inscripciones/hu-33/todo.md)

Aplicar `npm run bd:migrate` en el entorno de destino antes de iniciar el
backend actualizado. La migración 0053 agrega `"verificacionesInscripcion"`.
Cada consulta de habilitación al tramitar o revisar la inscripción guarda la
fecha, el resultado, el curso y la cuenta. La revisión identifica al administrador.
El historial no guarda el DNI ni el motivo de inhabilitación. La vista previa
de precios es de solo lectura.

La fuente es la proyección operativa de HU-43. El acceso oficial, la vigencia
y la vinculación de identidades dependen del CPPP (T-22). El operador debe
cargarla y renovarla en una transacción como se indica abajo. No usar datos
de demostración en esa carga. El registro de una cuenta no acredita afiliación.

- Con la opción de externos apagada, un DNI ausente o inhabilitado recibe el
  mismo aviso para acudir al CPPP. Una fila habilitada debe estar vinculada al
  titular. Mantener la opción apagada hasta que el CPPP apruebe NR-14.
- Si la proyección falta, está vacía o vencida, o su lectura excede dos
  segundos, la solicitud queda pendiente sin deuda, reserva, matrícula en
  sesiones ni acceso al aula. La base de la aplicación debe estar disponible
  para guardar la solicitud. El titular consulta su estado en el detalle.
- El administrador abre el curso y pulsa **Verificar en el padrón** junto
  al solicitante. Si la indisponibilidad continúa, la solicitud permanece
  en la lista. La revisión consulta el padrón sin permitir una aprobación
  manual que omita la habilitación.
- Al resolver se vuelven a comprobar la convocatoria, requisitos, precio y
  cupos. Si el cobro o la política cambiaron, o la tarifa externa no se
  confirmó, el titular debe volver a inscribirse. El plazo de pago previo
  comienza al crear la reserva. Una segunda revisión no duplica el cobro.

# HU-43 · Tarifas de colegiados y docentes externos

El administrador guarda en la creación o en la sección de cobro los importes
para colegiados y externos. Una tarifa general nula indica que falta
configurarla. El detalle de un curso activo muestra la cotización privada
del titular cuando se habilita la política. Al confirmar, Fastify vuelve a
consultar el padrón y comprueba el tipo y la versión de cobro. El intento
congela el importe, que se usa para la reserva o para la constancia.

`inscripcionExternaHabilitada=false` conserva el precio único para colegiados
habilitados y vinculados. Activar la política requiere la decisión del CPPP sobre la
admisión y las tarifas, un procedimiento para verificar identidad y una
fuente oficial con fecha de vigencia. El DNI declarado en el registro solo
identifica la cuenta. El descuento requiere una asociación verificada.

Para preparar la política, el operador autorizado aplica las migraciones
0034 a 0036. Importa la proyección completa en una transacción a
`"padronCppp"` y registra su vigencia en `"controlPadronCppp"` con `id=1`.
Cada fila lleva `dni`, `habilitado` y opcionalmente `"usuarioIdVerificado"`.
La vinculación corresponde al usuario cuya identidad verificó el operador.
Registrar `"validadoEn"` y `"vigenteHasta"` a partir de la fuente de entrega.
Los registros de DNI se mantienen en la base con acceso restringido. La
interfaz devuelve solo el DNI enmascarado de la cuenta autenticada.

Antes de habilitar, comprobar una tarifa verificada, una general, un DNI
inhabilitado y un padrón vencido en un entorno aislado. Preparar los cursos
con ambas tarifas y revisar cuentas históricas sin DNI. Ejecutar el build
manual, confirmar el respaldo y revisar las alertas de pagos y reservas.
Ante una incidencia, desactivar la política y reiniciar el backend para
dejar de admitir externos sin desactivar HU-33. Mantener los intentos y las deudas existentes.
