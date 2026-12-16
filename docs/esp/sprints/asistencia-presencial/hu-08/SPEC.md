# HU-08 · Anti-duplicado concurrente y cobertura de asistencia

Estado: especificación y plan aprobados con «implementa»; cambios preparados,
verificación de integración/cobertura reservada al usuario.
Fecha: 13 de diciembre de 2026. Responsable: Efrain Vitorino Marin, backend y BD.
Sprint: agrupación provisional `asistencia-presencial`, número sin asignar.
Clave de tarea Jira no proporcionada; no se infiere de HU-39.

[Plan](plan.md) · [Seguimiento](todo.md) · [Contrato histórico](../../../asistencia.md)
· [HU-39](../hu-39/SPEC.md).

## Objetivo y actores

Demostrar con el backend real que varias peticiones válidas para el mismo
participante y sesión persisten una sola asistencia, conservan su primera marca
y responden según el contrato. Exigir al menos 60 % agregado en cada métrica:
líneas, ramas y funciones del módulo completo actual de asistencia.

El agremiado registra por QR rotatorio. El administrador o instructor encargado
registra por QR personal o selección del inscrito tras búsqueda por DNI. El equipo
backend necesita evidencia repetible de atomicidad y cobertura, no una regla nueva.

## Decisiones confirmadas y pendientes

- El usuario confirmó que cobertura incluye todo el módulo actual, incluida HU-39.
- El usuario autorizó pruebas nuevas versionables para esta tarea, como excepción
  a la regla local de HU-39. Se conservan intactas las pruebas locales ignoradas y
  `.git/info/exclude`. Esta excepción permite reproducir la cobertura en CI.
- El usuario aprobó la implementación con «implementa».
- Ante la solicitud separada de autorización de entorno, el usuario eligió
  «Implementa; ejecutaré integración manualmente». El agente no prepara servicios
  ni ejecuta integración, migraciones, seeds o cobertura con BD. Las verificaciones
  reales y sus tres porcentajes quedan pendientes de esa ejecución manual.

## Estado comprobado inicialmente del repositorio

Base inspeccionada: `fd54a03`; árbol limpio al inicio. No se consultó ni modificó
el remoto. No se presume que los resultados históricos sean vigentes.

| Evidencia local (rutas desde la raíz) | Hecho y brecha |
| --- | --- |
| `backend/migraciones/0004_asistencias.sql` | Ya existe `UNIQUE (class_id, user_id)` y FK a inscripción. No se propone migración nueva. |
| `backend/src/repositories/asistencia/asistenciaRepository.ts` | `insertarAsistencia` comparte inserción `ON CONFLICT DO NOTHING RETURNING` entre rotatorio y puerta. Consulta posterior recupera la hora anterior. |
| `backend/src/repositories/clases/clasesRepository.ts` | `conClaseBloqueada` abre transacción, bloquea curso antes de sesión con `FOR SHARE`, confirma antes de retornar y revierte ante error. Los bloqueos compartidos permiten concurrir; la unicidad arbitra la inserción. |
| `backend/src/services/asistencia/asistenciaService.ts` | Revalida QR al entrar en la sección bloqueada y antes de insertar. Preserva cancelación, modalidad, política rotatoria, curso cerrado y matrícula/acceso. |
| `backend/test/integracion/asistencia.test.ts` | MAR-03 ya envía cinco solicitudes con `Promise.all`, exige un 201, cuatro 409 y una fila. No comprueba el código de cada conflicto ni todos los datos del ganador. MAR-06/07 cubren cancelación y expiración durante espera. |
| `backend/test/integracion/asistenciaPuerta.test.ts` | Suite local ignorada: contiene carrera de tres métodos, credencial, PDF y permisos. La carrera consulta una fila sin afirmar el conteo total. No está disponible en una copia limpia de Git. |
| `backend/package.json` | Cobertura exige 60/60/60, filtra `src/*/asistencia/*.ts` y `src/routes/asistencia.routes.ts`, pero ejecuta solo integración original. No hay medición actual ejecutada en esta fase. |
| `.github/workflows/calidad.yml` | Ya hay paso `npm run test:cobertura`; no hace falta modificar CI inicialmente. Su comentario sobre lockfiles difiere del lockfile local existente; resolver eso queda fuera de esta tarea. |
| `docs/esp/asistencia.md` | Evidencia histórica de octubre; contiene rutas de módulo y permisos antiguos. El código vigente admite admin e instructor asignado en lista; no restaurar las restricciones antiguas. |

Runtime local: Node 24.15.0 y npm 9.2.0. El proyecto requiere Node ≥24 y npm ≥11;
no instalar ni actualizar herramientas durante esta fase. Declaraciones relevantes:
Fastify `^5.12.8`, pg `^8.16.3`, tsx `^4.23.15`; Compose declara PostgreSQL 17 y Redis 8.
Son versiones declaradas, no prueba de servicios activos ni de paquetes instalados.

## Comportamiento y contrato que se conserva

Precondiciones: sesión autenticada, rol permitido, cuenta/acceso vigentes según
las comprobaciones actuales, inscripción elegible y sesión apta para el método.
No se cambia autenticación, reglas de cobro, permisos ni política de horarios.

Recorrido rotatorio: autorización de ruta → Zod valida cuerpo → firma y vigencia
del QR → clase indicada compatible → transacción curso/sesión → revalidaciones y
matrícula → inserción única → commit → 201 con clase y `horaRegistro` ISO `-05:00`.
El orden interno exacto de validaciones se conserva como está en código.
El actor se toma de la sesión, no del cuerpo.

Si existe marca, 409 `ASISTENCIA_YA_REGISTRADA`; rotatorio comunica la hora HH:mm
en el mensaje, puerta devuelve `details.horaRegistro` y perfil mínimo. No exigir
un campo nuevo al rotatorio. El ganador puede ser cualquiera de los métodos.
`created_by` y `origen` deben corresponder al ganador (`QR`, `QR_PUERTA` o `DNI`),
y las solicitudes perdedoras no cambian identificador, hora, actor ni origen.

Errores conservados: QR inválido 422, vencido 410, otra clase 409, clase inexistente
404, cancelación/virtual/rotatorio desactivado/curso cerrado 409; matrícula
ausente en rotatorio 403 `NO_INSCRITO`, en puerta 409 `NO_INSCRITO`.
Operador no autorizado 403. Los rechazos no escriben asistencia.
La firma personal no se acepta como rotatoria ni a la inversa.

Estados vacíos: una puerta sin presentes informa cero y recientes vacíos;
búsqueda exacta sin elegibles devuelve resultados vacíos sin exponer identidad;
credencial sin DNI o próxima sesión devuelve los nulos actuales; lista sin inscritos
mantiene ceros. Rectificar conserva las condiciones y auditoría existentes;
no se interpreta una eliminación autorizada como fallo de unicidad histórica.

## Alcance de cobertura

Inventario inicial: 15 archivos fuente coincidentes con los filtros actuales.

| Capa | Archivos bajo `backend/src/` |
| --- | --- |
| Servicios | `services/asistencia/asistenciaService.ts`, `asistenciaPuertaService.ts`, `credencialAsistenciaService.ts` (misma carpeta) |
| Controladores | `controllers/asistencia/asistenciaController.ts`, `asistenciaPuertaController.ts`, `credencialAsistenciaController.ts` (misma carpeta) |
| Repositorios | `repositories/asistencia/asistenciaRepository.ts`, `asistenciaPuertaRepository.ts`, `credencialAsistenciaRepository.ts` (misma carpeta) |
| DTO | `dto/asistencia/asistenciaDto.ts`, `asistenciaPuertaDto.ts` (misma carpeta) |
| Provider | `providers/asistencia/credencialPdf.ts` |
| Composición | `routes/asistencia.routes.ts` |
| Tipos | `entities/asistencia/asistencia.ts`, `asistenciaPuerta.ts`: solo tipos, sin sentencias ejecutables tras transpilar |

Son 13 archivos con código ejecutable y dos de tipos. Contrastar inventario con el
reporte V8 y justificar diferencias; no ocultar archivos sin cargar. No reducir
glob, umbrales ni ramas con comentarios de exclusión para lograr verde. Los
umbrales son agregados del conjunto, no 60 % obligatorio por archivo.

No forman parte del denominador `services/reuniones/asistenciaVirtual.ts`, QR,
autenticación ni repositorios de clases; sí se ejercitan como colaboradores reales
cuando el flujo los requiere. La aprobación del módulo completo se refiere a los
filtros actuales y HU-39, no a ampliar silenciosamente a todo el backend.

## Requisitos, aceptación y BDD

| ID / escenario | Dado | Cuando | Entonces observable |
| --- | --- | --- | --- |
| R1 / B1 · rotatorio | Inscrito elegible, sesión y token vigentes, sin marca | Cinco peticiones concurrentes del titular, en al menos tres rondas con fixture nuevo | Exactamente un 201 y cuatro 409 `ASISTENCIA_YA_REGISTRADA`; una fila de ese par clase/usuario, hora del ganador, actor titular y origen QR; conflictos indican la misma HH:mm. |
| R1 / B2 · métodos compartidos | Mismo inscrito, encargado válido y ambos QR válidos | Concurren rotatorio, QR personal y DNI para el mismo par | Un 201 y dos 409 con código de duplicado, una fila total; identidad, hora, actor y origen corresponden al ganador. Repetir con fixture nuevo, sin imponer ganador por orden. |
| R2 / B3 · persistencia e independencia | Marca confirmada y otro inscrito/otra sesión | Reenvío sobre la marca y registros sobre pares diferentes | La original conserva id/hora/actor/origen; los pares distintos se registran sin falso duplicado y sin revelar datos ajenos. |
| R2 / B4 · cambios durante espera | Petición esperando bloqueo de sesión | Se confirma cancelación o avanza el reloj hasta vencer QR | MAR-06/07 conservan 409 `CLASE_CANCELADA` o 410 `QR_EXPIRADO`, cero nuevas filas; esperas con plazo y limpieza garantizada. |
| R3 / B5 · límites y vacíos | Casos inválidos, operador ajeno, acceso revocado o datos vacíos | Se llama a marcar, puerta, consultas, credencial o PDF | Se mantienen permisos, estados, códigos y proyecciones mínimas vigentes; sin asistencia nueva ante rechazo; PDF privado válido y nulos/ceros coherentes. |
| R4 / B6 · cobertura completa | Servicios aislados preparados y suites del módulo disponibles | Se ejecuta comando único de cobertura | Todas las pruebas pasan, reporte incluye los 13 archivos ejecutables, ≥60 % en líneas, ramas y funciones por separado; comando sale 0. |
| R4 / B7 · control del umbral | Fixture temporal de prueba fuera del repositorio con cobertura insuficiente | Se ejecutan las mismas opciones de umbral con ese fixture | Salida no cero por umbral; no modificar ni debilitar scripts productivos para el ensayo. |

Las rondas son un mínimo de regresión, no una prueba de carga. Una barrera de inicio
común y, si se necesita para observar solapamiento, un bloqueo controlado con
conexiones distintas aportan evidencia; `Promise.all` por sí solo no prueba espera
en SQL. Cualquier espera se limita y filtra por conexiones/fixture propios, evitando
la consulta global de bloqueos como única evidencia. Fijar reloj de QR durante la
carrera y restaurarlo siempre; no depender de los últimos milisegundos de una ventana.

## Soluciones investigadas y decisiones

| Capacidad | Solución y fuentes | Decisión y alternativa descartada |
| --- | --- | --- |
| Unicidad persistida | UNIQUE y helper actual. [PostgreSQL 17 INSERT](https://www.postgresql.org/docs/17/sql-insert.html) | **Adoptar**. No Redis lock, mutex de proceso ni consulta previa seguida de insert; no aportan garantía superior a la restricción compartida. |
| Hora tras conflicto | Consulta posterior del repositorio. [READ COMMITTED](https://www.postgresql.org/docs/17/transaction-iso.html) | **Adoptar**. No sustituir por CTE que presuponga visibilidad de la fila en la misma sentencia del conflicto. |
| HTTP concurrente real | MAR-03, MAR-06/07 y caso local de puerta; [Fastify testing](https://fastify.dev/docs/latest/Guides/Testing/) | **Extender/componer** con `app.inject` y PostgreSQL reales. MSW/memoria no demuestran persistencia; no incorporar una herramienta de carga. |
| Cobertura y fallo | Node Test Runner ya disponible. [CLI 24.15.0](https://github.com/nodejs/node/blob/v24.15.0/doc/api/cli.md), [código del recolector](https://github.com/nodejs/node/blob/v24.15.0/lib/internal/test_runner/coverage.js) | **Extender** selección de suites y verificar inventario. Los includes filtran registros recolectados; no garantizan descubrir archivos nunca cargados. No agregar c8/Vitest al backend. |
| HU-39 reproducible | Prueba local de puerta como referencia; servicios y repositorios existentes | **Construir** solo pruebas de regresión equivalentes versionables, ya autorizadas como excepción. No copiar efectos de limpieza amplios ni depender de archivos ignorados. |

Canales usados: `rg`, historial/estado/diff e ignorados locales, catálogo de skills,
inventario de herramientas conectadas, documentación oficial web y GitHub público.
No hay conector de BD/Context7/GitHub especializado necesario entre las herramientas
habilitadas. Registro npm/PyPI y proyectos alternativos no consultados: la capacidad
está cubierta por dependencias existentes y no se propone paquete nuevo; por ello
no hay candidato nuevo que requiera evaluar licencia, mantenimiento o instalación.

## Verificación prevista y límites

Tras aprobación y autorización del entorno, comandos desde la raíz:

```bash
npm run typecheck -w backend
npm exec -w backend -- node --import tsx --test test/asistenciaService.test.ts
npm exec -w backend -- node --import tsx --test --test-concurrency=1 test/integracion/asistencia.test.ts test/integracion/asistenciaModulo.test.ts
npm run test:cobertura -w backend
git diff --check
```

`asistenciaModulo.test.ts` y `asistenciaModuloService.test.ts` ya están preparados.
`test:cobertura` incluye ambas integraciones y ambas unitarias de asistencia,
manteniendo los filtros y tres umbrales; ejecución serial por archivo permite las
carreras internas. `NODE_ENV=test`, BD desechable y Redis aislado deben estar
configurados de antemano y comprobados sin imprimir secretos. No se hereda sin
revisión `backend/.env`. Alinear primero npm ≥11 con el usuario; no actualizarlo
automáticamente. Revisar pre/post hooks de nuevo antes de ejecutar.

Las suites de asistencia migran en hooks y la original siembra usuarios. Se reemplazó
su limpieza por prefijo por IDs creados durante la ejecución. La nueva suite usa
personas y sesiones propias con limpieza por IDs; jamás apuntar las suites a datos
de trabajo o producción. Ambas exigen `NODE_ENV=test` antes de los hooks de escritura;
esa variable por sí sola no demuestra que el destino sea desechable. Limitar a cuentas sintéticas, no exportar
tokens/DNI ni activar salidas PDF/token opcionales del test local.

Se ejecutaron tipos y unitarias, además de un ensayo negativo temporal del umbral
sin servicios. No se ejecutaron integración ni conexiones a BD: los valores de
cobertura del módulo completo y el verde de persistencia siguen desconocidos. No se exige fase
roja ficticia si MAR-03 ya pasa; observar fallos reales de aserciones nuevas o del
umbral y registrar la causa. `inject` no acredita red TCP, cámara ni carga distribuida.
No hay cambios de UI/demo, dependencias, SQL, servicios productivos ni infraestructura.
CI fija `NODE_ENV=test` también en su paso de cobertura para cumplir la nueva guarda.
Si una prueba descubre defecto de producción, documentarlo y someter el
cambio de comportamiento a revisión del alcance antes de corregirlo.

Skills aplicadas: using-agent-skills y context-engineering para contexto;
spec-driven-development y planning-and-task-breakdown para trazabilidad;
interview-me para aclaraciones concretas; search-first (investigador de solo lectura)
y source-driven-development para reutilización y fuentes; security-and-hardening
para aislamiento/permisos/privacidad; code-review-and-quality para revisión documental;
git-workflow-and-versioning y versionado-git para entrega manual. Se preparan SPEC,
plan y tareas juntos por petición expresa del usuario. No se activan skills de UI,
despliegue ni dependencias nuevas. Durante la implementación se aplicaron también
incremental-implementation y test-driven-development; debugging-and-error-recovery
permitió corregir dos aserciones nuevas sin cambiar producción; code-simplification
centralizó la instantánea persistida de las pruebas; ci-cd-and-automation limitó el
ajuste del workflow a `NODE_ENV=test`. Evidencia en [todo.md](todo.md).
Build queda pendiente de ejecución manual del usuario.
