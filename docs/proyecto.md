# GestionCapa

Documentación del proyecto por área

Colegio Profesional de Profesores del Perú

Región Cusco

T-29 · SCRUM-340

Ingeniería de Software I · Semestre 2026-2

20 de diciembre de 2026 · Revisión técnica `53a01e0`

## Guía de lectura

GestionCapa reúne la oferta de capacitación del CPPP, las inscripciones, el cobro, las clases presenciales y virtuales, el aprendizaje y la certificación. Estas fichas aportan contexto para la elaboración posterior del informe semestral.

### Índice por recorrido

| Producto, arquitectura y pagos | Asistencia, aprendizaje y entrega |
|---|---|
| [01 · Producto y recorrido académico](#01-producto-y-recorrido-académico) | [12 · Asistencia presencial y correcciones](#12-asistencia-presencial-y-correcciones) |
| [02 · Interfaz y navegación](#02-interfaz-y-navegación) | [13 · Jitsi y sala virtual](#13-jitsi-y-sala-virtual) |
| [03 · Backend y contrato HTTP](#03-backend-y-contrato-http) | [14 · Ingreso, invitados y moderación](#14-ingreso-invitados-y-moderación) |
| [04 · Datos y trazabilidad](#04-datos-y-trazabilidad) | [15 · Asistencia virtual e híbrida](#15-asistencia-virtual-e-híbrida) |
| [05 · Identidad, perfil y consentimiento](#05-identidad-perfil-y-consentimiento) | [16 · Grabaciones y material audiovisual](#16-grabaciones-y-material-audiovisual) |
| [06 · Catálogo, sesiones y matrícula](#06-catálogo-sesiones-y-matrícula) | [17 · Aula, evaluación y trabajo final](#17-aula-evaluación-y-trabajo-final) |
| [07 · Pagos y derecho de acceso](#07-pagos-y-derecho-de-acceso) | [18 · Certificación, historial y programas](#18-certificación-historial-y-programas) |
| [08 · Izipay, tarjeta y Yape](#08-izipay-tarjeta-y-yape) | [19 · Avisos, correo y reportes](#19-avisos-correo-y-reportes) |
| [09 · Pasarelas y conciliación](#09-pasarelas-y-conciliación) | [20 · Entornos y despliegue](#20-entornos-y-despliegue) |
| [10 · Transferencias, efectivo y recibos](#10-transferencias-efectivo-y-recibos) | [21 · Calidad y evidencia local](#21-calidad-y-evidencia-local) |
| [11 · Promociones y convocatorias](#11-promociones-y-convocatorias) | [22 · Entregas y revisión del Scrum Master](#22-entregas-y-revisión-del-scrum-master) |

### Cómo interpretar la evidencia

**Implementación.** Las fuentes enlazan la revisión técnica del código y las guías del repositorio. Las condiciones de cada función dependen del rol, de los datos y de la configuración del entorno.

**Pruebas.** La ficha 21 separa los casos simulados de las pruebas con API y base local. La comprobación de la versión publicada sigue pendiente. Las referencias a guías locales requieren la carpeta del proyecto.

**Entrega.** La ficha 22 permite registrar aportes y dictámenes. Los roles de la aplicación y las responsabilidades del equipo se documentan por separado.

## 01 Producto y recorrido académico

Una persona puede explorar cursos sin cuenta. Para participar debe iniciar sesión y confirmar la inscripción. Al medir el uso del sistema se cuentan por separado las visitas, solicitudes, reservas e inscripciones con acceso.

### De la oferta a la matrícula

1. **Preparación.** Administración crea el curso, define modalidad, cupos y cobro, y gestiona la publicación. Puede clasificar la oferta por categorías y etiquetas, programar sesiones y decidir sobre la convocatoria.
2. **Selección.** La portada y `/capacitaciones` permiten filtrar la oferta pública. El enlace corto `/c/:id` abre la ficha. El inicio de sesión conserva la selección válida del curso.
3. **Inscripción.** El servidor comprueba el estado del curso, plazas, cierre, requisitos previos y situación del solicitante. Si falta una verificación del padrón, la solicitud puede quedar en revisión. La inscripción tardía tiene su propio control de permisos y motivo.

| Modalidad de cobro | Resultado cuando se cumplen las condiciones |
|---|---|
| `GRATUITO` | El participante accede sin generar un cobro por el curso. |
| `PREVIO` | Se reserva una plaza. El pago debe cumplir el plazo para habilitar el acceso. |
| `CERTIFICADO` | Se accede al curso. Si corresponde cobrar el documento, la entrega queda retenida hasta confirmar el pago. |

Un [paquete](../backend/src/services/pagos/promocionesService.ts) reúne reservas bajo una obligación de pago. Un [programa](../backend/src/repositories/certificados/programasRepository.ts) agrupa cursos de aprobación y exige un mínimo de horas para la certificación.

### Del aprendizaje al documento

El instructor trabaja con las sesiones asignadas, los materiales y las evaluaciones. Según los requisitos del curso, cuentan la asistencia, el avance, la nota y el trabajo final. El foro corresponde a una sesión. El historial permite al agremiado consultar su trayectoria.

Para el cierre conjunto, administración necesita las sesiones terminadas y debe respetar el plazo de siete días desde la última sesión. Un trabajo entregado pendiente de calificación puede bloquear el cierre. Los cursos grabados con requisitos o aprobación se evalúan por inscripción. La consulta pública por código se separa de la descarga protegida del PDF.

**Fuentes** · [Inscripción](../backend/src/services/cursos/inscripcionService.ts) · [Convocatorias](../backend/src/routes/convocatorias.routes.ts) · [Certificación](../backend/src/services/certificados/certificadosService.ts) · [Trabajos](../backend/src/services/cursos/trabajosService.ts)

## 02 Interfaz y navegación

React y TypeScript presentan una aplicación de una sola página. React Router selecciona la vista, TanStack Query gestiona las consultas y Axios envía las peticiones. Tras el acceso normal, los tres roles llegan a `/inicio` y reciben un panel distinto.

### Rutas principales por rol

| Acceso | Puntos de entrada y tareas |
|---|---|
| Público | `/capacitaciones` para buscar, `/registro` para crear la cuenta y `/verificar` para consultar constancias. |
| Administrador | `/admin/clases` para programar, `/admin/pagos/conciliar` para revisar cobros por referencia y `/admin/reportes` para consultar indicadores. El estado del sistema está en `/admin`. |
| Instructor | `/instructor/clases` muestra sus clases. Desde el curso gestiona materiales, requisitos y evaluaciones según su asignación. |
| Agremiado | `/catalogo` y `/participante/cursos` separan la oferta de los cursos propios. `/participante/escanear` permite leer el QR de clase. `/participante/mi-qr` muestra la credencial personal. |

### Qué cambia con el entorno

En desarrollo con MSW, las respuestas simuladas viven en el navegador. El aula de ejemplo es `/cursos/24001/aula`. Con la API real, la ruta `/cursos/:id/aula` carga el aula del curso y admite lecciones. Los enlaces heredados de coordinador redirigen al administrador a su lista de clases.

El código habilita por defecto la asistencia por sesión, invitados y grabaciones. La plantilla de entorno repite `VITE_ASISTENCIA_SESION` con valores opuestos y fija `VITE_INVITADOS_SALA=false`. Conviene comprobar los valores efectivos al comparar capturas. Sedes, quitar material, contraseña temporal al crear cuentas y reintento de correo son opciones de interfaz desactivadas por defecto con la API real.

**Bandeja de pagos.** La pantalla `/admin/pagos` existe. La lista filtrada y la búsqueda de deudas por DNI tienen [respuestas simuladas](../frontend/src/mocks/pagos.ts). La API revisada permite gestionar una obligación por referencia y carece de esos dos listados específicos.

**Comprobación.** Al abrir una ruta administrativa, el agremiado vuelve a su panel. La API verifica los permisos de cada petición.

**Fuentes** · [Guía de frontend](frontend.md) · [Rutas](../frontend/src/rutas.tsx) · [Menú](../frontend/src/components/layout/Navegacion.tsx) · [Capacidades](../frontend/src/lib/capacidades.ts) · [Plantilla](../frontend/.env.example)

## 03 Backend y contrato HTTP

Fastify expone la API bajo `/api`. Al iniciar, registra los controles HTTP, errores, auditoría y autorización. Antes de aceptar tráfico verifica las migraciones, asegura el administrador inicial y comprueba la conexión con Redis.

### Cómo se procesa una inscripción

1. **Entrada.** El agremiado envía `POST /api/cursos/:id/inscribirme`. El servidor valida el JWT, la vigencia de la sesión, la cuenta, el rol y el consentimiento cuando corresponde.
2. **Decisión.** El controlador delega al servicio. La regla de inscripción consulta la oferta y el padrón, revisa los intentos anteriores y determina la tarifa y el estado aplicable.
3. **Persistencia.** El repositorio coordina la transacción. Las comprobaciones bajo bloqueo evitan que dos solicitudes concurrentes consuman la misma plaza disponible.
4. **Respuesta.** El controlador distingue un alta nueva (201), un resultado previo (200) y una verificación pendiente (202). Para decidir si hay acceso, la interfaz también debe leer el estado devuelto.

### Ejemplos de autorización

| Operación | Alcance |
|---|---|
| `GET /api/publico/cursos` | Catálogo público filtrado, sin sesión. |
| `GET /api/cursos/:id/inscritos` | Administración e instructor autorizado. |
| `POST /api/asistencia/marcar` | Agremiado que presenta un token de clase válido. |
| `GET /api/cursos/:id/mi-asistencia/detalle` | Consulta del propio agremiado. |
| `POST /api/cursos/:id/cerrar` | Administración, sujeta a las reglas de cierre. |

### Separación de responsabilidades

Las rutas conectan controladores, servicios, repositorios y proveedores. Los DTO validan entradas con Zod. Los servicios reciben dependencias que las pruebas pueden sustituir. La matriz define el acceso por método y ruta. Una entrada de contrato sin controlador puede responder 501 después de autorizar al usuario.

**Fuentes** · [Arquitectura y SOLID](arquitecturaBackend.md) · [Arranque](../backend/src/app.ts) · [Autorización](../backend/src/plugins/autorizacion.ts) · [Permisos](../backend/src/plugins/permisos.ts) · [Controlador de cursos](../backend/src/controllers/cursos/cursosController.ts)

## 04 Datos y trazabilidad

PostgreSQL conserva el expediente académico y los cobros. Redis mantiene controles temporales como bloqueos de acceso, límites de peticiones y revocación de sesiones. Para reconstruir lo ocurrido en un curso hay que distinguir el registro de la persona, la matrícula y cada sesión.

### Relación entre los registros

| Área | Datos y significado |
|---|---|
| Identidad | `users` identifica la cuenta. El padrón permite comprobar la afiliación. Las aceptaciones se vinculan a una revisión de los documentos legales. |
| Oferta | `cursos` reúne la oferta, `modulos_curso` sus módulos y `materiales_curso` los recursos. Una fila de `classes` puede estar vinculada al curso. |
| Inscripción | `inscripciones_curso` refleja el estado de la persona en el curso. `intentosInscripcion` conserva los intentos. `enrollments` asocia personas a clases concretas. |
| Cobro | `obligacionesPago` representa la deuda. `operacionesPago` identifica las operaciones y `hechosPago` registra hechos financieros para su conciliación. |
| Aprendizaje | `avanceContenido`, `intentosEvaluacion` y `trabajosCurso` registran evidencias distintas. El curso puede formar parte de un programa. |
| Entrega | `entregasConstancia` permite distinguir documentos retenidos y emitidos. Las operaciones sobre certificados quedan en `auditoriaCertificados`. |

### Cómo interpretar una asistencia

Las marcas de QR, puerta y reunión quedan en `attendances`. La vista `estadoAsistencia` toma en cuenta el modo de la clase y la última decisión de `cambiosAsistencia`. Una corrección conserva el estado anterior, el autor y el motivo. Contar solo las marcas originales puede producir un total diferente de la planilla.

### Evolución del esquema

El corte incluye 70 migraciones, hasta `0070-grabacionesSesion.sql`. El registro `schema_migrations` guarda la versión y la suma de comprobación. Para corregir una estructura aplicada se crea una migración posterior. El servidor detecta pendientes al iniciar.

**Fuentes** · [Migrador](../backend/src/shared/migraciones.ts) · [Inscripción y pagos](../backend/migraciones/0023-inscripcionCobro.sql) · [Asistencia](../backend/migraciones/0068-asistenciaSesion.sql) · [Control de acceso en Redis](../backend/src/repositories/auth/seguridadAccesoRepository.ts)

## 05 Identidad, perfil y consentimiento

La cuenta identifica a la persona. El rol define qué operaciones puede solicitar y la afiliación al CPPP interviene en la inscripción y la tarifa. Una cuenta activa puede tener una verificación de padrón pendiente.

### Vías de acceso

| Recorrido | Qué comprueba el sistema |
|---|---|
| Registro con DNI | Valida datos personales y de contacto, detecta duplicados y comprueba la aceptación de los textos vigentes. Una cuenta repetida devuelve 409. |
| Correo y contraseña | El servidor comprueba las credenciales y el estado de la cuenta. Los fallos repetidos pueden bloquear temporalmente el acceso. El cierre de sesión revoca la credencial. |
| Google | Si se habilita, el flujo usa la identidad de Google y regresa a `/api/auth/google/callback`. Distingue la identidad vinculada, la vinculación a una cuenta y el registro de una persona nueva. |
| Recuperación y perfil | Los enlaces de recuperación y confirmación del nuevo correo caducan a los 30 minutos. Se consumen al confirmar la operación. Cambiar el correo invalida las sesiones anteriores. |

### Documentos legales y datos académicos

El sistema conserva la versión de términos y privacidad que aceptó cada persona. Cuando cambia la publicación, puede pedir una nueva aceptación al instructor o al agremiado antes de continuar. La preparación E2E usa textos sintéticos sin valor institucional.

Desde el perfil se gestionan datos de contacto y formación. Administración puede buscar cuentas por nombre, DNI o correo. El instructor autorizado consulta la lista de inscritos del curso. El servidor limita los datos disponibles para cada operación.

**Comprobación.** Comparar el acceso de un usuario activo con el de una cuenta desactivada. Repetir con una revisión legal pendiente y comprobar que se conserva el destino después de aceptar. Usar solo cuentas de prueba.

**Fuentes** · [Acceso](../backend/src/controllers/auth/authController.ts) · [Google](../backend/src/services/auth/authGoogleService.ts) · [Perfil](../backend/src/services/auth/cuentaService.ts) · [Consentimiento](../backend/src/routes/legal.routes.ts) · [Pruebas de formación](../backend/test/integracion/academico.test.ts)

## 06 Catálogo, sesiones y matrícula

El catálogo público muestra la oferta que puede difundirse. La ficha privada añade las condiciones del titular. Una clase puede existir de forma independiente o estar asociada a un curso como sesión.

### Publicación y distribución

Administración crea el curso, asigna instructor y fija modalidad, horas, cupos, precio y tipo de documento. El catálogo permite combinar búsqueda, modalidad, categoría, etiqueta y cobro. La ficha pública excluye el listado de inscritos y los materiales privados.

El enlace corto `/c/:id` permite compartir la ficha. Express prepara los metadatos de la vista previa para enlaces públicos. El sitio institucional puede consultar cursos vigentes mediante `GET /api/publico/cursos/vigentes` con el origen habilitado.

### Qué puede detener una inscripción

| Control | Resultado y siguiente paso |
|---|---|
| Curso previo | Si la persona todavía debe completarlo, se detiene la reserva antes de generar un pago. Se rechazan vínculos circulares entre cursos. |
| Padrón y tarifa | El servidor contrasta la identidad y la habilitación. Si el padrón está indisponible, puede crear una solicitud pendiente. Administración vuelve a comprobarla. La tarifa general depende de la política de externos. |
| Vacantes y cierre | La comprobación de la última plaza se hace con bloqueo del curso. El cierre configurado o la primera sesión programada determinan el límite de inscripción para cursos con sesiones. |
| Inscripción tardía | Después del cierre, administración o el instructor autorizado pueden tramitarla con motivo. Se registra el autor y si hubo sobrecupo. Las justificaciones previas tienen un límite. |

### Cambios posteriores

Al programar una sesión se verifica el horario del instructor y la modalidad. La reprogramación conserva la relación con los inscritos. La cancelación impide el acceso a la clase. Los cambios producen avisos y pueden actualizar la reunión vinculada.

**Fuentes** · [Oferta](../backend/src/controllers/cursos/cursosController.ts) · [Matrícula](../backend/src/services/cursos/inscripcionService.ts) · [Cierre](../backend/migraciones/0066-inscripcionTardia.sql) · [Sesiones](../backend/src/controllers/clases/clasesController.ts) · [Vista previa](../frontend/vistaCurso.js)

## 07 Pagos y derecho de acceso

El proyecto separa la obligación de pago, el intento de cobro y el acceso al curso. Esto permite investigar un abono recibido después del vencimiento sin asignar automáticamente una plaza que ya pudo ocupar otra persona.

### Cómo nace la obligación

| Política | Cuándo se cobra y qué queda habilitado |
|---|---|
| Gratuito | El importe es cero y la matrícula admitida da acceso. La asistencia y los requisitos académicos siguen siendo exigibles. |
| Pago previo | La reserva queda en `PENDIENTE_PAGO`. El titular consulta el importe y el plazo en el curso. El acceso a materiales, asistencia y sala requiere que la inscripción quede habilitada. |
| Pago de constancia | Se cursa antes de pagar. Si el participante cumple los requisitos, se conserva su resultado y la entrega queda retenida. Tras confirmar el pago se procesa la emisión. |

### Tres plazos diferentes

1. **Inscripción.** La fecha de cierre determina si se aceptan nuevas solicitudes ordinarias. La inscripción tardía tiene controles propios.
2. **Reserva individual.** En pago previo, el plazo configurado corre desde la inscripción. Repetir la petición conserva el vencimiento del intento vigente.
3. **Cierre general de pago.** En cursos con sesiones puede existir un límite adicional. Rige el primero de ambos vencimientos. Reabrir el cobro permite nuevas reservas y, si se decide, añadir cupos.

**Ejemplo.** Una reserva de dos horas comienza a las 16:30 y el pago general cierra a las 17:00. La reserva vence a las 17:00. Si el servidor recibe una transferencia válida para revisión a las 16:55, conserva la plaza mientras se revisa, aunque la aprobación llegue después.

**Control de cambios.** Si el precio o la modalidad cambiaron desde la consulta, el servidor puede devolver `COBRO_MODIFICADO`. El titular debe revisar la oferta actual antes de confirmar.

**Fuentes** · [Política](esp/cobro/politica.md) · [Condiciones](../backend/src/dto/cursos/cobroDto.ts) · [Plazos](../backend/migraciones/0065-plazoPago.sql) · [Pago previo](../e2e/prb/real/cobroPrevio.spec.ts) · [Pago de constancia](../e2e/prb/real/cobroConstancia.spec.ts)

## 08 Izipay, tarjeta y Yape

Izipay Web Core es la pasarela registrada para abrir nuevos pagos en línea. El backend decide qué instrumentos ofrece para cada orden exigible. La disponibilidad en el comercio publicado requiere verificación independiente.

### Del importe al formulario

1. **Consultar.** El titular abre `/cursos/:id/pagar`. La API entrega el desglose de las opciones disponibles mediante `GET /api/pagos/:id`.
2. **Cotizar.** El servidor calcula en céntimos el importe base, la comisión y el total en PEN. Firma la cotización con la identidad de la orden, comercio, entorno, instrumento y vencimiento.
3. **Iniciar.** La interfaz envía el instrumento, la cotización y una clave única a `POST /api/pagos/:id/intentos`. Si la cotización venció o cambió, el servidor responde 409 y requiere revisar el total.
4. **Abrir.** El backend crea la sesión con el proveedor. El navegador carga el formulario correspondiente a tarjeta o Yape. La sesión cifrada se conserva hasta 14 minutos y puede recuperarse mientras la operación y el derecho de pago sigan vigentes.

### Ejemplo de cotización

| Concepto | Cálculo ilustrativo sobre una orden de S/ 80,00 |
|---|---|
| Importe base | 8 000 céntimos después de aplicar cualquier descuento válido. |
| Comisión | Con 350 puntos básicos de ejemplo, 8 000 × 350 / 10 000 = 280 céntimos. |
| Total mostrado | S/ 82,80. La comisión se redondea al céntimo más cercano. |

El ejemplo usa una tarifa hipotética. La configuración distingue `izipayComisionTarjeta` e `izipayComisionYape`. Una opción sin comisión configurada se omite. Una comisión explícita de cero sí permite calcular el total.

**Resultado.** El navegador puede indicar cierre o pérdida de comunicación. La aplicación consulta el estado de la orden antes de ofrecer el comprobante.

**Fuentes** · [Checkout](../frontend/src/servicios/pagoCheckout.ts) · [Formulario Izipay](../frontend/src/servicios/izipay.ts) · [Cotización](../backend/src/services/pagos/cotizacionPago.ts) · [Importes](../backend/src/entities/pagos/pago.ts) · [Sesiones](../backend/src/repositories/pagos/consultasPagoRepository.ts)

## 09 Pasarelas y conciliación

La conciliación compara una operación guardada con el resultado del proveedor. El sistema puede seguir resolviendo cobros anteriores aunque deje de admitir nuevos intentos por ese medio.

### Responsabilidad de cada adaptador

| Pasarela | Nuevos intentos | Operaciones anteriores |
|---|---|---|
| Izipay | Requiere `izipayHabilitado`, configuración del comercio y al menos una opción válida. | Puede consultar resultados con el alta activa o con `izipayConciliacionHabilitada`. |
| Culqi | El registro desactiva las altas. El frontend carece de una opción de checkout activa para Culqi. | Con `culqiHabilitado`, el adaptador consulta eventos o cargos anteriores y verifica su correspondencia con la operación local. |

### Confirmación y recuperación

El aviso de Izipay llega a `POST /api/pagos/notificaciones/izipay`. El backend verifica la respuesta firmada, localiza la operación por transacción u orden y contrasta los datos del comercio, instrumento e importe. Para Culqi consulta el cargo con el proveedor. Un aviso entrante por sí solo no acredita dinero.

- **Interrupción.** Si falla la apertura, la operación puede quedar en `INCIERTO`. Antes de volver a cobrar, se consulta el intento original. Reutilizar la misma clave con la misma petición permite recuperar su resultado.
- **Revisión.** Administración dispone de `POST /api/pagos/:id/conciliar`. Culqi necesita una referencia del cargo. Si falta, la API pide aportarla. Un proceso periódico revisa operaciones abiertas de adaptadores habilitados.
- **Incidencia.** Un importe discrepante, múltiples resultados o un abono tardío requieren comprobar el registro financiero y la situación de la matrícula por separado.

**Prueba de aceptación.** Usar el entorno de pruebas del comercio para comprobar aprobación, rechazo, cancelación y reenvío del aviso. Verificar una sola acreditación y conservar referencias anonimizadas. El caso E2E local sustituye el formulario externo.

**Fuentes** · [Adaptadores](../backend/src/services/pagos/pasarelasService.ts) · [Izipay](../backend/src/providers/pagos/izipay.ts) · [Culqi](../backend/src/providers/pagos/culqi.ts) · [Conciliación](../backend/src/services/pagos/pagosService.ts) · [Prueba en línea](../e2e/prb/real/pagoEnLinea.spec.ts)

## 10 Transferencias, efectivo y recibos

El agremiado puede declarar un abono bancario cuando hay un destino habilitado. Administración consulta y revisa la operación por referencia en `/admin/pagos/conciliar`. Para efectivo, el administrador registra la recepción directamente.

### Transferencia bancaria

1. **Datos de destino.** El sistema conserva para la obligación el banco, titular, cuenta y CCI ofrecidos. Un cambio posterior de configuración no sustituye el destino ya comunicado.
2. **Declaración.** El titular indica la referencia y fecha de la operación y adjunta un voucher privado en PDF, JPEG o PNG de hasta 5 MiB. La API guarda el archivo y la operación en la misma transacción.
3. **Revisión.** La operación queda en `DECLARADO`. Administración contrasta el abono con el extracto. Si lo rechaza, registra el motivo. Si lo confirma, el sistema actualiza el pago y genera el evento de correo correspondiente.

### Controles de la evidencia

| Situación | Tratamiento |
|---|---|
| Consulta del voucher | El titular o administración descarga el archivo desde la operación. El detalle general devuelve metadatos y disponibilidad. |
| Archivo vencido | La política de retención es de tres meses. La descarga vencida responde 410. En una declaración todavía pendiente, el titular puede reponer el último archivo vencido y conservar el historial. |
| Repetición | La API distingue un reintento idéntico de una solicitud con la misma clave y datos distintos. La referencia se normaliza para detectar duplicados. |
| Efectivo | Administración aporta importe, fecha y referencia. Una operación incompatible en curso o una incidencia pendiente puede impedir el registro. |

### Comprobante interno

El titular y administración pueden solicitar el PDF con `GET /api/pagos/:id/comprobante` si el cobro está confirmado y el comprobante disponible. Un fallo SMTP deja la decisión financiera intacta. El PDF acredita la recepción interna y no equivale a una factura tributaria.

**Fuentes** · [Controlador](../backend/src/controllers/pagos/pagosController.ts) · [Vouchers](../backend/src/repositories/pagos/vouchersRepository.ts) · [Transferencias](../backend/src/repositories/pagos/transferenciasRepository.ts) · [Gestión por referencia](../frontend/src/paginas/pagos/EfectivoPagina.tsx) · [Prueba](../e2e/prb/real/transferenciaPago.spec.ts)

## 11 Promociones y convocatorias

Un descuento modifica el importe de una orden. Un paquete combina reservas de varios cursos. La convocatoria determina si cada curso sigue disponible y qué atención requiere una cancelación.

### Cupones y paquetes

| Operación | Regla que debe conservarse |
|---|---|
| Crear un cupón | Administración define código, descuento fijo en céntimos, usos y vigencia. La última fecha se interpreta en Lima. |
| Aplicar el descuento | El titular aplica un solo cupón antes de la primera operación sobre una orden pendiente y exigible. El saldo debe seguir siendo positivo. Repetir el código en la misma orden conserva el importe. |
| Volver a cotizar | El descuento modifica la base de la comisión. La interfaz vuelve a consultar la orden antes de iniciar el pago en línea. |
| Comprar un paquete | Se validan los cursos y se reserva el conjunto en una transacción. Si uno carece de cupo, se revierte la compra. Las reservas comparten el identificador de pago y el menor plazo. |

**Ejemplo.** Para dos cursos de un mismo paquete existen dos matrículas vinculadas a una orden. El total recaudado se obtiene contando esa orden una vez. Una confirmación fuera de plazo exige conciliación y no habilita matrículas parciales.

### Si la convocatoria cambia

1. Administración define el mínimo y el corte. El proceso periódico revisa inscripciones confirmadas y genera avisos para la decisión.
2. Administración puede confirmar, postergar o cancelar. Postergar o cancelar exige motivo y suspende nuevas inscripciones mientras se mantenga ese estado.
3. Ante una cancelación, el titular de un pago confirmado puede solicitar devolución o traslado. Administración registra la atención o el rechazo con una referencia o motivo.

**Límite.** Registrar una solicitud de devolución deja constancia del trámite. Para acreditar el reintegro se necesita la evidencia del movimiento correspondiente.

**Fuentes** · [Cupones](../backend/src/repositories/pagos/promocionesRepository.ts) · [Paquetes](../backend/src/services/pagos/promocionesService.ts) · [Convocatorias](../backend/src/repositories/cursos/convocatoriasRepository.ts) · [Prueba de cancelación](../e2e/prb/real/convocatoria.spec.ts)

## 12 Asistencia presencial y correcciones

Una sesión puede recibir marcas desde un QR proyectado, la puerta o una reunión. La lista efectiva también depende del modo de asistencia y de las decisiones posteriores registradas por personal autorizado.

### Cómo se obtiene la marca

| Método | Operación y control |
|---|---|
| QR de clase | El instructor o administrador proyecta el código. El agremiado lo escanea o sigue su enlace. El token rota en ventanas de 30 segundos y vence al terminar cada ventana. |
| QR personal | En `/participante/mi-qr` el agremiado muestra su credencial. Administración o el encargado autorizado la lee en la puerta de la sesión. |
| Búsqueda por DNI | El operador de puerta localiza a la persona y confirma la marca. Se comprueba la inscripción y se evitan duplicados aunque cambie el método. |
| Lista manual | El responsable cambia el modo de la sesión y guarda las decisiones. Se conserva el historial para explicar diferencias frente a la evidencia automática. |

### Correcciones y justificaciones

El instructor asignado o el administrador consulta la lista, elige al participante y registra la decisión. El historial conserva estado anterior, estado nuevo, autor, fecha y motivo. La justificación puede incluir sustento privado. Las ausencias justificadas dentro del límite aplicable se excluyen del denominador sin añadir presencias.

Transcurridas 48 horas desde el fin de la sesión, solo administración puede editar con motivo. La emisión de constancias o la indisponibilidad de la sesión también pueden bloquear la edición.

### Descargas

La lista de una sesión y la planilla del curso se ofrecen en PDF y Excel. El backend comprueba permisos, genera el archivo y registra la descarga. El agremiado consulta el detalle propio. Para investigar un desacuerdo se compara la lista efectiva con el historial de cambios.

**Fuentes** · [QR](../backend/src/services/qr/qrToken.ts) · [Puerta](../backend/src/services/asistencia/asistenciaPuertaService.ts) · [Correcciones](../backend/src/services/asistencia/asistenciaSesionService.ts) · [Planillas](../backend/src/services/asistencia/planillaAsistenciaService.ts) · [Descargas](../e2e/prb/real/descargasAsistencia.spec.ts)

## 13 Jitsi y sala virtual

GestionCapa decide quién puede entrar a una sesión. Jitsi proporciona la comunicación audiovisual. El navegador carga la biblioteca de la instalación de Jitsi y utiliza una interfaz propia para la reunión.

### Componentes que intervienen

| Componente | Responsabilidad |
|---|---|
| React y lib-jitsi-meet | La página de sala gestiona dispositivos, participantes, audio y video, pantalla compartida, chat y manos levantadas. Al salir libera las pistas locales. |
| Fastify y PostgreSQL | Guardan el estado de la reunión, horario, políticas, invitaciones, accesos y retiros. La API comprueba la relación de la persona con la clase antes de emitir una credencial. |
| Prosody | El módulo de GestionCapa consulta el permiso vigente de ingreso, decide la espera y sustituye la conexión anterior de la misma identidad. El componente de eventos comunica entradas y salidas. |
| Jicofo y Jitsi Videobridge | Jicofo coordina la conferencia y el puente transporta los medios en las llamadas que lo utilizan. La dirección anunciada por el puente debe ser alcanzable desde los dispositivos. |

### Sincronización con la programación

Una sesión virtual o de modalidad `AMBAS` crea una reunión con el mismo horario. Reprogramarla actualiza la sala programada. Si pasa a presencial, se cancela la sala todavía programada. Cancelar la clase cancela también una reunión iniciada. Finalizar una reunión es una operación distinta que calcula asistencia.

### Condiciones de operación

El proyecto fija la distribución `stable-11248-2`. La configuración requiere habilitación, dominio, aplicación y secretos independientes para credenciales y eventos. La instalación prevista usa HTTPS en producción. La guía de infraestructura contempla la dirección anunciada por JVB y el tráfico UDP 10000.

**Diagnóstico.** Una respuesta 503 al solicitar credenciales puede indicar que Jitsi está deshabilitado. Una respuesta 200 confirma la emisión. Probar audio y video entre dos equipos permite comprobar la comunicación.

**Fuentes** · [Instalación](reuniones.md) · [Versión](../infraestructura/jitsi/version.json) · [Prosody](../infraestructura/jitsi/gestioncapa.lua) · [Sincronización](../backend/src/repositories/reuniones/reunionesRepository.ts) · [Cliente Jitsi](../frontend/src/servicios/salaJitsi.ts)

## 14 Ingreso, invitados y moderación

Desde `/reuniones`, administración y el instructor autorizado pueden gestionar la sala. Los inscritos acceden desde la sesión correspondiente. El enlace de invitación permite recibir a una persona externa sin crear una cuenta académica.

### Admisión por identidad

| Persona | Modo INVITADOS | Modo TODOS |
|---|---|---|
| Anfitrión autorizado | Entrada directa con moderación. | Entrada directa con moderación. |
| Inscrito con acceso vigente | Entrada directa una vez iniciada la reunión. | Espera la admisión del anfitrión. |
| Invitado con enlace válido | Espera admisión o rechazo. | Espera admisión o rechazo. |

### Recorrido de una invitación

1. El anfitrión genera un enlace individual. La aplicación guarda una huella del código y muestra la página `/sala/i/:codigo` si está habilitada la capacidad de invitados.
2. La visita puede consultar los datos antes del inicio. El canje solo se permite durante la reunión iniciada. Cuando se anuncia una grabación, se solicita aceptar el aviso.
3. El invitado indica su nombre. El canje exitoso consume el enlace y genera una identidad separada. La visita espera en el vestíbulo y queda fuera de asistencia y certificación.

### Dentro de la llamada

La credencial de Jitsi vale cinco minutos para una sala concreta. Prosody vuelve a consultar la autorización. Conectarse de nuevo con la misma cuenta sustituye la conexión anterior. La caducidad de la credencial no corta por sí misma una llamada activa.

El anfitrión puede gestionar solicitudes, silenciar, conceder la palabra y retirar participantes. La interfaz permite entrar sin dispositivos e intentar activarlos después. El navegador controla los permisos de cámara y micrófono.

**Comprobación.** Probar ambos modos de espera, el segundo canje del mismo enlace y el reingreso tras un retiro. Conservar únicamente el resultado y la hora de la prueba.

**Fuentes** · [Sala](../frontend/src/paginas/reuniones/SalaReunionPagina.tsx) · [Invitaciones](../frontend/src/paginas/reuniones/ControlInvitados.tsx) · [Credencial](../backend/src/providers/jitsi/credencialJitsi.ts) · [Acceso](../backend/src/services/jitsi/eventosJitsiService.ts) · [Evidencia previa de HU-64](esp/sprints/sala-virtual/hu-64/todo.md)

## 15 Asistencia virtual e híbrida

La asistencia virtual se calcula cuando el anfitrión finaliza la reunión. La referencia es el intervalo entre el inicio efectivo y el cierre, con el inicio programado como respaldo si falta el real. Abrir la página u obtener una credencial no concede minutos de asistencia.

### Del evento al registro académico

1. Prosody comunica entradas y salidas. La API valida la procedencia de los eventos y descarta a los invitados para el cálculo académico.
2. Al finalizar, el servicio cierra los intervalos abiertos. Para cada inscrito recorta las conexiones al periodo de referencia y une los tramos que coinciden.
3. Compara los segundos únicos con el porcentaje mínimo de la reunión. Se exige tiempo positivo. Una expulsión impide acreditar la asistencia virtual aunque se alcance el porcentaje.
4. Se guardan segundos, porcentaje, resultado y expulsión. Si procede, se registra la marca de clase respetando las restricciones de asistencia. Una marca presencial existente se conserva.

### Ejemplo de cálculo

| Registro ficticio | Minutos que aporta |
|---|---|
| Reunión de 10:00 a 11:00 | 60 minutos de referencia. Para este ejemplo se configura un mínimo del 80 %. |
| Conexión de 10:00 a 10:30 | 30 minutos. |
| Segundo intervalo de 10:25 a 10:50 | 20 minutos adicionales. Los cinco minutos superpuestos ya se contaron. |
| Resultado | 50 de 60 minutos, equivalentes al 83,33 %. Un inscrito sin expulsión supera el mínimo del ejemplo. |

### Cómo investigar una diferencia

Consultar el resultado de la reunión finalizada y la lista efectiva de la clase. Revisar la identidad, las horas reales, los intervalos y el modo manual o automático. En un curso híbrido se cuenta una presencia por sesión aunque haya evidencia de sala y de puerta.

**Fuentes** · [Cálculo](../backend/src/services/reuniones/asistenciaVirtual.ts) · [Cierre](../backend/src/services/reuniones/reunionesService.ts) · [Conexiones](../backend/src/repositories/jitsi/conexionesRepository.ts) · [Pruebas del cálculo](../backend/test/asistenciaVirtual.test.ts) · [Integración](../backend/test/integracion/sesionesVirtuales.test.ts)

## 16 Grabaciones y material audiovisual

El proyecto distingue el aviso previo de grabación, la publicación posterior de un enlace y las lecciones de un curso grabado. Cada operación tiene diferentes permisos y efectos académicos.

### Qué significa cada recurso

| Recurso | Origen y alcance |
|---|---|
| Aviso de la sala | El anfitrión anuncia que prevé grabar y se solicita aceptación al ingresar cuando corresponde. La configuración de Jitsi mantiene desactivadas la grabación del servidor y la transmisión en directo. |
| Grabación de una sesión | Administración o el instructor de esa sesión publica, reemplaza o retira un enlace después de la hora de fin en Lima. Se admite un enlace por sesión. |
| Lección de YouTube | El curso puede incluir videos complementarios. La marca manual de una lección se distingue del tiempo medido para un video obligatorio. |
| Video obligatorio | El aula aplica el porcentaje configurado de reproducción y, en cursos grabados con secuencia, controla el orden de acceso y la habilitación de la evaluación. |

### Publicación y consulta

La ruta `/cursos/:id/grabaciones` enumera las sesiones de cursos presenciales, virtuales o híbridos. Las canceladas se omiten. El instructor ve las que tiene asignadas. El agremiado necesita acceso vigente y solo recibe los enlaces disponibles. La publicación genera avisos para los inscritos con acceso y deja una entrada de auditoría.

La API comprueba los videos de YouTube con el proveedor configurado y revisa sus metadatos periódicamente. Drive se abre en otra pestaña y depende de los permisos del archivo. Reproducir una grabación no modifica la asistencia.

**Caducidad.** La consulta deja de entregar enlaces tres meses calendario después del cierre efectivo del curso, en hora de Lima. Este límite controla la entrega de enlaces desde GestionCapa. El archivo permanece bajo el control del proveedor externo.

**Fuentes** · [Configuración de Jitsi](../infraestructura/jitsi/configuracionJitsi.mjs) · [Grabaciones](../backend/src/services/cursos/grabacionesService.ts) · [Vigencia](../backend/src/repositories/cursos/grabacionesRepository.ts) · [Metadatos](../backend/src/jobs/procesosLecciones.ts) · [Pruebas](../backend/test/integracion/grabaciones.test.ts)

## 17 Aula, evaluación y trabajo final

El instructor prepara materiales y evaluaciones. El sistema consulta los requisitos de la inscripción para determinar qué debe completar cada participante. Una nota aprobatoria puede coexistir con un trabajo o una lección pendiente.

### Actividades del curso

| Actividad | Qué valida o conserva el servidor |
|---|---|
| Material y avance | El titular necesita acceso vigente. Los documentos y videos obligatorios contribuyen al progreso según la configuración. El servidor comprueba los bloqueos aunque se use un enlace directo. |
| Foro por sesión | El inscrito y el instructor pueden preguntar y responder mientras el hilo esté abierto. Administración puede moderar mensajes. La consulta se limita a personas autorizadas. |
| Evaluación | El instructor prepara preguntas de opción múltiple y publica la evaluación. Administración configura la política de nota e intentos. El agremiado recibe preguntas sin la clave de respuestas. |
| Intento adicional | Después de agotar los intentos, un instructor autorizado o administración puede conceder una oportunidad individual. La autorización corresponde a esa persona y evaluación. |
| Trabajo final | El instructor fija plazo y nota mínima. El participante entrega un PDF legible, sin contraseña y de hasta 5 MiB. El instructor registra la calificación y un comentario. |

### Secuencia de aprendizaje

En un curso grabado con videos obligatorios en orden, la aplicación identifica la lección pendiente. Intentar abrir una posterior puede devolver `LECCION_BLOQUEADA`. El cuestionario de salida permanece bloqueado hasta completar la secuencia exigida. Retroceder en un video conserva los segundos ya acreditados.

### Antes de cerrar

La primera entrega fija las condiciones del trabajo. El instructor puede calificar después del vencimiento y antes del cierre. El cierre colectivo se bloquea si existen entregas sin calificar o participantes con plazo todavía abierto y trabajo pendiente. Para cursos grabados certificables se evalúa cada inscripción.

**Fuentes** · [Avance](../backend/src/services/avance/avanceService.ts) · [Foro](../backend/src/services/cursos/foroService.ts) · [Evaluaciones](../backend/src/services/evaluaciones/evaluacionesService.ts) · [Trabajo final](../backend/src/services/cursos/trabajosService.ts) · [Prueba del aula](../backend/test/integracion/aulaGrabada.test.ts)

## 18 Certificación, historial y programas

La constancia de participación y el certificado de aprobación responden a condiciones académicas distintas. El servicio considera los requisitos aplicables al curso, la elegibilidad del participante y la política de cobro antes de entregar el documento.

### Ciclo del documento

| Momento | Decisión o evidencia |
|---|---|
| Evaluación | Se revisan asistencia, contenidos, examen y trabajo según el curso. Las excepciones justificadas se limitan a las reglas históricas de participación que las permiten. |
| Retención | Si falta el pago de la constancia se conserva el resultado académico. La entrega retenida todavía carece de PDF emitido y de horas certificadas. |
| Emisión | El sistema prepara el documento y su código. El titular lo encuentra en Mis certificados. La marca de demostración depende de la autorización de emisión disponible. |
| Verificación | La consulta pública admite código o QR. La búsqueda por DNI requiere también el primer apellido. El archivo completo queda restringido al titular y administración. |
| Corrección o anulación | Administración registra la operación sobre el certificado del curso. La validez actual determina su aporte al historial y a los programas. |

### Historial académico

El historial reúne cursos, sesiones, asistencia y certificados. Las horas acumuladas parten de certificados válidos y descuentan la duración de las sesiones justificadas del curso. Se agrupan por año de emisión en Lima. En el porcentaje de asistencia, las justificaciones admitidas pueden reducir el denominador sin añadir presencias.

### Programas de especialización

Administración agrupa de 2 a 100 cursos distintos de aprobación. El titular debe acreditar todas las aprobaciones vigentes, alcanzar las horas mínimas y cumplir el plazo de doce meses desde el primer inicio computable. La credencial de programa es de demostración, tiene código propio y evita duplicar las horas del historial. Anular una aprobación necesaria invalida la credencial acumulativa.

**Fuentes** · [Emisión](../backend/src/services/certificados/certificadosService.ts) · [Horas](../backend/src/services/historial/historialCalculos.ts) · [Programas](../backend/src/repositories/certificados/programasRepository.ts) · [Prueba de aprobación](../backend/test/integracion/certificadosAprobacion.test.ts)

## 19 Avisos, correo y reportes

Un cambio de sesión, una transferencia o una emisión pueden dejar varios registros. Para resolver una consulta se revisa primero el estado de la operación, después el aviso interno y, por último, el resultado del envío por correo.

### Comunicación con el participante

| Canal | Evidencia y límites |
|---|---|
| Campana de avisos | Muestra reservas, inscripciones, pagos, cambios de clase, grabaciones y documentos. Abrir la lista conserva el contador. Seleccionar el aviso registra la lectura antes de navegar. |
| Correo de cursos | La cola procesa eventos de inscripción, cambios y emisión. La entrega depende del transporte SMTP, el remitente y el origen público configurados. |
| Correo de pagos | Una confirmación puede adjuntar el recibo interno. Un rechazo comunica el motivo. El resultado del correo se consulta por separado del estado financiero. |
| Panel administrativo | En `/admin/notificaciones/correo` el personal autorizado consulta estados y filtros. La aceptación por el servidor SMTP no acredita la lectura del destinatario. |

Los errores temporales de la cola tienen esperas de 1, 5, 15 y 60 minutos. Hay resultados fallidos y otros inciertos. Antes de decidir un reenvío hay que comprobar qué ocurrió con el intento anterior.

### Reportes de capacitación

En `/admin/reportes`, administración filtra por curso y fechas. Los indicadores incluyen horas dictadas, certificados, presentes y oportunidades de asistencia. El detalle por curso reúne inscripciones, notas, pagos y documentos. El servicio permite exportar PDF o Excel y pide acotar las fechas si el detalle supera 10 000 filas.

**Ejemplo de revisión.** Si un participante pagó y todavía no ve su constancia, consultar el cobro y sus incidencias, comprobar requisitos y estado de entrega y revisar el correo al final. Un envío fallido, una entrega retenida y una evaluación pendiente requieren acciones distintas.

**Fuentes** · [Avisos](../frontend/src/servicios/avisos.ts) · [Cola SMTP](../backend/src/services/notificaciones/colaCorreoService.ts) · [Procesos periódicos](../backend/src/jobs/procesosCobro.ts) · [Reportes](../backend/src/services/reportes/reportesService.ts) · [Plantillas](correos/README.md)

## 20 Entornos y despliegue

El monorepositorio usa npm workspaces para el frontend y el backend. La referencia del proyecto es Node.js 24 y npm 11. El entorno local con API utiliza PostgreSQL 17 y Redis 8. Los comandos se ejecutan desde la raíz.

### Reproducción local

1. **Dependencias.** Ejecutar `npm install --include=dev --include=optional`. Para explorar únicamente la simulación, usar `npm run dev:demo` y abrir `http://localhost:5173/login`.
2. **API local.** Para trabajar con persistencia, preparar `backend/.env` con `npm run env:init` y crear `frontend/.env` desde la plantilla si aún no existe. Revisar puertos y fijar `VITE_USE_MOCKS=false` y `VITE_API_URL=/api`.
3. **Servicios.** Ejecutar `docker compose --env-file backend/.env up -d --wait` y comprobar que las conexiones apuntan a la base de desarrollo. Aplicar `npm run migrate` y revisar `npm run migrate:estado`.
4. **Datos de prueba.** Usar `npm run seed` en desarrollo y luego `npm run dev`. El frontend escucha por defecto en 5173 y la API en 8080. Las cuentas de ejemplo solo se siembran fuera de producción.

### Topología prevista para producción

El proxy HTTPS envía `/api/` a Fastify y el resto a Express. En producción Express sirve los archivos estáticos y usa un origen HTTPS para las vistas previas de cursos. Los valores de Vite incorporados a los archivos del navegador se deben comprobar en la versión publicada.

### Contraste pendiente en destino

| Comprobación | Resultado que debe registrarse |
|---|---|
| Identificar la publicación | Origen público, fecha, revisión de frontend y API y estado de migraciones del destino. |
| Consultar `GET /api/health` | Comprobar `database` y `redis` en estado `ready`. Conservar el resultado sin datos privados. |
| Abrir la aplicación | Comparar los recorridos por rol, cobros por referencia, ingreso a Jitsi, asistencia, grabaciones y documentos. Anotar diferencias y servicios desactivados. |

**Fuentes** · [Entorno](../backend/.env.example) · [Instalación local](../README.md#instalación-local-integrante-nuevo) · [Compose](../docker-compose.yml) · [Express](../frontend/server.js) · [Salud](../backend/src/services/health/healthService.ts) · [Proxy HTTPS](esp/sprints/seguridad/t-08/despliegue.md)

## 21 Calidad y evidencia local

La revisión contrasta rutas de React, controladores registrados, permisos, migraciones y pruebas. Los resultados siguientes corresponden al código de la revisión indicada en la portada, ejecutado con Node.js 26.13.1 y npm 11.20.0.

### Comprobaciones ejecutadas

| Prueba | Resultado local |
|---|---|
| `npm run typecheck` | Backend y frontend sin errores de tipos. |
| `npm run e2e:tipos` | Pruebas y configuraciones de Playwright sin errores de tipos. |
| `npm test` | 958 pruebas de backend, 277 de frontend y 8 del servidor Express aprobadas. |
| Migraciones | 70 aplicadas en una instancia temporal de PostgreSQL 17. |
| `npm run test:integracion` | 716 de 716 aprobadas con la preparación de CI. |
| Playwright con MSW | 66 casos aprobados entre escritorio y móvil emulado. |
| Playwright con API local | 32 casos aprobados con PostgreSQL 17 y Redis 8. |

### Qué cubren los recorridos

**Demo.** Se seleccionaron catálogo público, inicio, permisos por rol, rutas, asistencia por sesión y grabaciones. Los casos incluyen selección de curso al iniciar sesión, acceso denegado y retorno desde un QR.

**API local.** A los 18 casos de acceso, catálogo, matrícula, certificados, descargas y grabaciones se sumaron 14 sobre cobros, transferencias, promociones, convocatorias, correo, sesiones híbridas, foro, evaluaciones, trabajos y programas. Izipay se probó con checkout sustituido. Jitsi requiere además validar la llamada en destino.

**Integración.** En la base solo migrada pasaron 714 de 716 pruebas. Dos casos de [PER-07](../backend/test/integracion/permisos.test.ts) recibieron 403 al intentar retirar la grabación del curso 1, sesión 1. En otra base, tras migrar y ejecutar `npm run seed` dos veces como en [CI](../.github/workflows/calidad.yml), pasó la suite completa.

### Límites de la verificación

Las pruebas de integración escriben en la base configurada. El preparador reinicia las clases de `gestioncapa_e2e`. Usar servicios desechables. Los recorridos seleccionados no cubren toda la suite E2E, dispositivos físicos ni operaciones con servicios externos en producción.

El build es manual y queda fuera de esta tarea documental. La ejecución de CI y el despliegue requieren evidencias propias.

**Fuentes** · [Comandos](../package.json) · [Integración](../backend/test/integracion) · [Perfil demo](../playwright.config.ts) · [Perfil real](../playwright.real.config.ts) · [Preparador](../backend/src/scripts/e2e.ts) · [CI](../.github/workflows)

## 22 Entregas y revisión del Scrum Master

Registrar una fila por aporte, incluso si varias personas comparten una ficha. La autoría de SCRUM-342 consta en Git (`7bb0d69`). La entrega personal queda por confirmar.

### Registro de entregas

| Documento | Integrante y fecha de entrega | Evidencia en destino | Revisión del Scrum Master |
|---|---|---|---|
| [01 · Producto](#01-producto-y-recorrido-académico) | Por confirmar | Pendiente | Pendiente |
| [02 · Frontend](frontend.md) | 007chino · 20/12/2026 (autoría en Git) | Pendiente | Pendiente |
| [03 · Backend](arquitecturaBackend.md) | Por confirmar | Pendiente | Pendiente |
| [04 · Datos](#04-datos-y-trazabilidad) | Por confirmar | Pendiente | Pendiente |
| [05-06 · Acceso y matrícula](#05-identidad-perfil-y-consentimiento) | Por confirmar | Pendiente | Pendiente |
| [07-11 · Pagos](#07-pagos-y-derecho-de-acceso) | Por confirmar | Pendiente | Pendiente |
| [12-16 · Asistencia y Jitsi](#12-asistencia-presencial-y-correcciones) | Por confirmar | Pendiente | Pendiente |
| [17-19 · Aprendizaje y reportes](#17-aula-evaluación-y-trabajo-final) | Por confirmar | Pendiente | Pendiente |
| [20 · Operación](#20-entornos-y-despliegue) | Por confirmar | Pendiente | Pendiente |
| [21 · Calidad](#21-calidad-y-evidencia-local) | Por confirmar | Pendiente | Pendiente |
| [22 · Coordinación](esp/sprints/documentacion/t-29/todo.md) | Por confirmar | Pendiente | Pendiente |

### Cómo cerrar la revisión

1. **Cada integrante** consigna su nombre, rol, fecha y enlace al aporte del repositorio o de la carpeta del proyecto. Si falta un rol del equipo, añade su fila.
2. **El responsable del entorno** identifica la publicación revisada. Adjunta por área la ruta, el rol de prueba, el resultado observado y una evidencia sin credenciales, documentos de identidad ni datos de participantes.
3. **El Scrum Master** compara cada aporte con la implementación y la evidencia en destino. Registra su nombre, fecha, resultado y observaciones por fila. Si hay diferencias, identifica al responsable de la corrección y vuelve a comprobarla.
4. **La persona que integra el informe** usa los aportes revisados, conserva el alcance de las pruebas e identifica las funciones deshabilitadas.

**Estado del corte.** La documentación técnica está disponible para revisión. Siguen abiertos el contraste del despliegue, la confirmación individual y el visto bueno del Scrum Master.
