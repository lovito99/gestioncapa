# HU-57 · Seguimiento

[SPEC](SPEC.md) · [Plan](plan.md) · [Borrador generado solicitado](borradorLegal.md).

## Preparación

- [x] Leer tarea, instrucciones raíz/sprint, HU-41 y registro HU-50.
- [x] Consultar Git solo lectura: HEAD `8e8526f`, estado/diff limpios al inicio.
- [x] Revisar DTO, transacciones de altas, auditoría, guard, sesiones, formularios,
  pie, ambos detalles del curso, mocks y pruebas/configuración.
- [x] Consultar Astryx search/component sin instalación ni scaffolding.
- [x] Investigar fuentes oficiales con investigador de solo lectura y revisar aviso CPPP.
- [x] Confirmar bloqueo de privados de AGREMIADO e INSTRUCTOR, incluso JWT abierto.
- [x] Registrar solicitud de continuar con contenido generado, sin texto CPPP identificado.
- [x] Redactar borrador con marcadores institucionales, SPEC, plan y trazabilidad BDD.
- [x] Aprobar expresamente SPEC/plan mediante «implementa», incluidas las propuestas editoriales y de publicación.
- [ ] CPPP completa y aprueba textos, versión/referencia, conservación y derechos.
- [x] Registrar decisión: «Implementa; ejecutaré integración y E2E manualmente».

## Implementación preparada (no equivale a verificación con BD)

- [x] T57-01 · Contrato editorial y decisiones registradas; texto institucional pendiente (C01/02/07).
- [x] T57-02 · Escribir migración aditiva y repositorio (C02/06/07), sin aplicar SQL.
- [x] T57-03 · Preparar publicación operativa y validación de artefacto (C06/07/08), sin publicar.
- [x] T57-04 · Servicio/DTO/controlador de lectura y aceptación propia (C01/02/05/06/08/09).
- [x] T57-05 · Componer rutas y escribir pruebas HTTP sin BD e integración (C01/02/06/07/08/09).
- [ ] Control A · Inmutabilidad, concurrencia, primera hora y rollback.
- [x] T57-06 · Conectar alta clásica y evidencia en transacción (C01/02/06).
- [x] T57-07 · Conectar alta Google y preservar plazo original al reintentar (C01/02/04/06/09).
- [x] T57-08 · Guard por petición y excepciones exactas; prueba HTTP unitaria (C04/05/08/09).
- [x] T57-09 · Estado legal en `/auth/me` (C04/05/08).
- [ ] Control B · Roles, cuentas históricas, inactividad/revocación y logout.
- [x] T57-10 · Implementar páginas públicas de lectura versionada (C03/07/08/10).
- [x] T57-11 · Añadir enlaces en pie y ambos detalles del curso (C03/10).
- [x] T57-12 · Formulario compartido con decisiones explícitas (C01/02/06/08/10).
- [x] T57-13 · Estado frontend y tratamiento del 403 legal (C04/05/08/09).
- [x] T57-14 · Renovación con salida y retorno local permitido (C04/05/08/10).
- [x] T57-15 · MSW con revisión/historial sintéticos y pruebas (C01/03/04/05/08).
- [x] T57-16 · Tipos, unitarias, lint y E2E preparados (C01…10).
- [ ] T57-16 · Ejecutar integración/E2E y comprobar foco, teclado y cuatro anchos en navegador.
- [ ] Control C · Todos los criterios con evidencia, sin confundir mocks con persistencia.
- [ ] Build, migración y publicación manuales, tras aprobación CPPP del texto.

## Evidencia de planificación · 14 de diciembre de 2026

| Comprobación | Resultado |
| --- | --- |
| Git | Consulta local de estado, diff e historial. Ninguna operación reservada al usuario. Los cambios HU-08 del turno anterior están en HEAD y no pertenecen a esta tarea. |
| Backend | Booleano requerido y auditoría de URL ya existentes; no catálogo legal ni guard de aceptación. Hallazgo estático, no nueva prueba funcional aprobada. |
| Frontend | Formulario compartido, aviso externo y pie existentes; dos detalles de curso, sin renovación; query de sesión Infinity requiere tratamiento explícito. |
| Astryx | CLI/Core 0.7.16 fuera de proyecto; CheckboxInput y Dialog consultados. Proyecto sin dependencia Core. No instalación, init, plantilla ni archivos generados por CLI. |
| Fuente institucional | Página externa de privacidad consultada: habilidad/trámites; no versión aprobada específica identificada. Usuario autorizó borrador generado para continuar. |
| Normativa y técnica | ANPD/El Peruano, PostgreSQL/OWASP y TanStack oficiales consultados; fuentes enlazadas en SPEC y borrador. No se declara cumplimiento. |
| Runtime/scripts | Node 24.15.0 y npm 9.2.0; npm inferior al ≥11 requerido. Frontend typecheck usa modo build y Playwright real tiene preparación de datos; no ejecutados. |
| Revisión documental | `git diff --check` correcto. Python 3 verificó enlaces locales y espacios de los cinco Markdown, y presencia de 16 tareas y 10 criterios/escenarios. Manifiesto revisado con la estructura del sprint existente. |
| Pruebas/tipos/visual | No ejecutados en esta fase de documentos. Resultados de historias anteriores no se atribuyen a HU-57. |
| Build/migraciones/seeds | No ejecutados; build no aplica al cambio documental. |

Revisión de calidad y seguridad del diseño: se explicita la incompatibilidad del
cuerpo de alta anterior, la prohibición de inferir consentimiento, las excepciones
exactas del guard, el tratamiento de caché de sesión y los conflictos de publicación.
El texto generado conserva marcadores visibles y su estado de borrador; no se
confunde aprobación técnica del plan con aprobación institucional del contenido.

## Evidencia de implementación · 14 de diciembre de 2026

Se conservaron los documentos preparados en el turno anterior. No se modificaron
las pruebas locales ignoradas HU-41/HU-39 ni sus exclusiones. La ejecución real
con servicios y navegador fue reservada expresamente al usuario.

| Verificación | Comando / resultado |
| --- | --- |
| Rojo inicial | Desde backend: `node --import tsx --test test/legalService.test.ts`, fallo esperado por módulo legal inexistente. Tras implementarlo: cuatro pruebas verdes. |
| Contratos, guard y auth | Desde backend: `node --import tsx --test test/legalService.test.ts test/legalHttp.test.ts test/authService.test.ts test/arquitectura.test.ts`, 42/42. HTTP usa Fastify/JWT reales con repositorio falso, sin PostgreSQL/Redis. |
| Reintento Google | `node --import tsx --test test/legalGoogleService.test.ts test/legalService.test.ts test/legalHttp.test.ts`, 6/6. Regresión añadida tras hallazgo de revisión; no se fabricó un rojo modificando producción. |
| Backend local completo | Desde backend: `node --import tsx --test 'test/*.test.ts'`, 675/675, 37 suites, sin fallos/omitidas, salida 0. Incluye archivos locales previos; el conteo puede diferir en una copia limpia de Git. |
| Frontend | Desde frontend: `node ../node_modules/vitest/vitest.mjs run`, 201/201, 34 archivos, salida 0. Tras el último endurecimiento del retorno `//[` se repitió la suite enfocada de tres pruebas y pasó. |
| Servidor frontend | Desde frontend: `node --test test/servidor.prueba.js`, 7/7, salida 0. No ejecuta build. |
| Tipos | Desde raíz: `node node_modules/typescript/bin/tsc -p backend/tsconfig.json --noEmit`, `-p backend/tsconfig.test.json`, `-p frontend/tsconfig.app.json --noEmit` y `-p e2e/tsconfig.json`, salidas 0. No se usó `tsc -b`. |
| Lint | Desde raíz: `node node_modules/oxlint/bin/oxlint frontend/src`, sin errores. Se corrigió una dependencia de efecto nueva. Quedan dos advertencias previas en `mocks/pdfTexto.ts` y `paginas/cursos/CursosPagina.tsx`, archivos no modificados por esta tarea. |
| Revisión adversarial | Revisor con contexto nuevo examinó SQL/repositorio/guard/altas. Encontró el TTL de Google reducido a 60 s al restaurar identidad tras rechazo legal. Se corrigió con vencimiento original obtenido de Redis TIME/PTTL y restauración CAS sin extenderlo. Usuario eligió mantener revisión local. |
| Cierre de revisión | El mismo revisor comprobó la corrección del vencimiento y no encontró defectos concretos adicionales. Revisión estática; no acredita Redis o PostgreSQL ejecutados. |
| Ensayo real pendiente | `legal.test.ts` y `legalGoogle.test.ts` escritos y comprobados por tipos; no ejecutados. Incluyen publicación/aceptación concurrente, primera hora, rollback, versión obsoleta, JWT abierto y TTL. |
| Visual/E2E pendientes | `e2e/prb/real/legal.spec.ts` y `e2e/prb/demo/legal.spec.ts` escritos y con tipos correctos; no ejecutados ni presentados como verificación visual aprobada. |
| Infraestructura y publicación | No se crearon servicios ni se aplicó 0053, seeds o publicación legal. El ejemplo JSON está marcado BORRADOR y el CLI lo rechaza. Build manual pendiente. |

Los chequeos usaron Node/TypeScript/Vitest/Oxlint ya instalados directamente;
npm local 9.2.0 no satisface el ≥11 del proyecto. No se instaló ni actualizó nada.
Un primer test de marcado falló por una regex que cruzaba dos etiquetas `label`;
se corrigió el test para inspeccionarlas por separado, sin cambiar el comportamiento.

### Archivos y decisiones efectivas

- Backend: `entities/dto/services/repositories/controllers/legal`, raíz
  `routes/legal.routes.ts`, migración 0063 y `scripts/publicarLegal.ts`.
  Adaptaciones de auth clásica/Google, permisos, guard, `/me` y composición app.
- Pruebas nuevas: `backend/test/legalService.test.ts`, `legalHttp.test.ts`,
  `legalGoogleService.test.ts`, `test/integracion/legal.test.ts` y `legalGoogle.test.ts`.
  Publicación se prueba en legalService, sin un archivo separado publicacionLegal.test.
- Regresiones: `backend/test/legalFixtures.ts` y 28 suites anteriores expresan la
  precondición de que su actor sintético aceptó el paquete antes del caso de negocio.
  El fixture no elimina aserciones, cambia el guard ni oculta errores; completa los
  campos legales nuevos en altas de fixtures conservando valores inválidos explícitos.
  Los tests HU-57 nuevos usan `app.inject` directo para probar el rechazo. Los tests
  ignorados antiguos siguen intactos y no forman parte del comando enfocado nuevo.
- E2E: `scripts/e2e.ts` genera historial sintético solo en su base exclusiva
  verificada; no se ejecutó. Helpers de registro adaptados a dos casillas. No hay
  backfill de cuentas ni publicación institucional en el seed normal.
- Frontend: `types/legal.ts`, `servicios/legal.ts`, páginas `paginas/legal`,
  componentes `components/legal`, formulario compartido, contexto/guard de sesión,
  interceptor, enlaces en pie/detalles y helpers MSW de acceso.
- Demo: `mocks/legal.ts` mantiene versiones/aceptaciones sintéticas en
  `gc.demo.legal` para lectura en otra ventana. Su historial inicial es un fixture
  declarado, no aceptación institucional ni evidencia de persistencia real.
- Documentación: API, registro, SPEC/plan/seguimiento, manifiesto/instrucciones y
  `publicacion.ejemplo.json`. El borrador generado permanece sin aprobación CPPP.

### Ejecución manual pendiente

Con Node ≥24, npm ≥11 y PostgreSQL/Redis **desechables** configurados, desde raíz:

```bash
NODE_ENV=test npm exec -w backend -- node --import tsx --test --test-concurrency=1 test/integracion/legal.test.ts test/integracion/legalGoogle.test.ts test/integracion/registro.test.ts
npm exec -- playwright test --config playwright.real.config.ts e2e/prb/real/legal.spec.ts
npm exec -- playwright test e2e/prb/demo/legal.spec.ts
```

Revisar sus hooks: integración migra y escribe fixtures; los ensayos de rollback
alteran temporalmente restricciones en la base aislada. Playwright real ejecuta
e2e:prep, que crea/reinicia la base E2E y sus datos sintéticos. No usar datos habituales.
Registrar resultados reales para cerrar controles A/B/C; no dar por verificados
PostgreSQL, Redis, navegador, Google o SMTP de destino por las unitarias.

Antes de activar en producción, CPPP debe completar y aprobar el texto final y
referencia, conservación y derechos. Preparar artefacto con UUID estable nuevo,
ambos textos sin marcadores y `estado:APROBADO`. El ejemplo actual es solo borrador.
La migración 0063 se aplica manualmente y el operador autorizado publica el artefacto:

```text
npm run legal:publicar -w backend -- <ruta-al-artefacto-real-aprobado.json>
```

No ejecutar el ejemplo como publicación. Sin paquete aprobado vigente el backend
falla cerrado para los roles afectados. No desplegar una activación incompleta;
el usuario conserva build, operaciones Git y autorización de publicación.

## Registro futuro

Por incremento: criterio/BDD, archivos, comando/directorio, entorno anonimizado,
resultado/exit code, rojo real observado y verde, limitaciones y pendientes. Si solo
falla el test por una aserción incorrecta, distinguirlo de un defecto de producción.
No guardar DNI, tokens, correo personal, contraseñas o información de terceros en evidencias.

Persistencia exige PostgreSQL real aislado; UI requiere interacción real accesible,
no solo snapshot. La prueba con proveedor Google simulado no acredita Google/SMTP
de destino. No marcar criterios completos por descubrimiento de tests o tipos correctos.

## Conciliación con la rama remota

- Se conservaron recuperación y perfil, panel, reportes, requisitos, convocatorias
  y portada remotos. El flujo de HU-57 usa una sola política legal y dos decisiones.
- Se corrigieron el registro, las rutas legales, el guard demo de certificados
  y el montaje de rutas legales y de cuenta. Las URL antiguas del frontend
  redirigen al flujo vigente. Las pruebas remotas de consentimiento se adaptaron
  al contrato de revisión UUID; no se ejecutó integración.
- Se renumeró la migración legal local aún no aplicada a 0053; las migraciones
  remotas 0049–0052 se conservaron intactas.
- Tipos del código y pruebas versionadas aprobados. El chequeo completo local
  detecta dos llamadas antiguas de `rutaParaLog` en la suite ignorada de HU-41;
  se conservó intacta según las instrucciones del sprint.
- Integración, E2E, migraciones, publicación legal y build permanecen manuales.
- Verificación de la conciliación: 743 pruebas unitarias de backend, 208 de
  frontend y 8 del servidor web aprobadas. Repetidas las pruebas afectadas del
  guard y los mocks de consentimiento tras ampliar los casos de regresión.
  Tipos frontend, E2E y fuentes/pruebas backend versionadas aprobados.
  Lint sin errores, con tres advertencias existentes en el árbol fusionado.
  Validación estática de las 53 migraciones sin versiones duplicadas y
  `git diff --check` aprobados; no se conectó a PostgreSQL ni Redis.

## Revisión local del 16 de diciembre de 2026

Sobre `4bff87b` se revisaron las altas, la evidencia transaccional, la consulta en
hora de Lima, la autorización, la lectura y el reingreso. Se mantuvieron las
migraciones y el contenido del borrador. Los resultados corresponden a los
archivos presentes en esta copia con Node 26.13.1 y npm 11.20.0.

- C57-01/06. Las pruebas de contrato cubren ambos tipos de registro. Las de
  React con happy-dom y respuesta simulada 409 comprueban el bloqueo con una
  sola decisión, la conservación del perfil y el reinicio de las dos casillas
  antes de enviar la nueva revisión. Se alineó el mensaje de tratamiento de
  datos con la API. El primer ensayo del formulario requirió simular la edición
  con el setter nativo del navegador para que React detectara los cambios.
- C57-03/07. Se reprodujeron enlaces duplicados en ambos detalles de curso y
  pérdida de revisión entre documentos. Las pruebas pasan con un enlace por
  texto en cada detalle y el pie, navegación dentro del paquete y rechazo de
  revisiones inválidas o repetidas. La validación de publicación rechazó los
  marcadores en metadatos tras reproducir que admitía `PENDIENTE-CPPP`.
- C57-04/05/08. Se reprodujeron la pérdida del formulario al revalidar y del
  destino de perfil o QR al renovar. Las pruebas comprueban la conservación
  del formulario autorizado y el bloqueo ante cambio de revisión o error.
  Invertir temporalmente la condición de aceptación hizo fallar los dos casos
  de ruta protegida. Se restauró la condición y ambos pasaron.

| Comprobación desde la raíz | Resultado |
| --- | --- |
| `npm test` | 733 backend, 212 frontend y 8 servidor web aprobadas. Node advirtió sobre localStorage sin archivo en las pruebas de mocks. |
| `npm run typecheck -w backend` | Fuentes y pruebas aprobadas. |
| `node_modules/.bin/tsc -p <config> --noEmit` | Aprobados `frontend/tsconfig.app.json`, `frontend/tsconfig.node.json` y `e2e/tsconfig.json`. |
| `npm run lint -w frontend` | Sin errores. Tres advertencias previas en AuthContext.tsx, CursosPagina.tsx y pdfTexto.ts. |
| `git diff --check` | Sin errores. |

Los controles A, B y C siguen pendientes de integración con PostgreSQL y Redis,
E2E y comprobación visual manual. La hora de Lima se revisó en el SQL sin
ejecutarlo. También quedan pendientes el build manual, la migración y la
publicación con aprobación institucional del CPPP.

## Corrección de la versión duplicada de HU-57

- El historial de `main` ocupa las versiones 0001 a 0062. Se mantuvo 0053 para
  las verificaciones de inscripción de HU-33 y se renumeró el consentimiento
  de HU-57 a `0063-consentimientoLegal.sql` sin cambiar su SQL.
- El nuevo caso BD-08 de `backend/test/migraciones.test.ts` reprodujo el fallo
  por dos archivos 0053. Tras la corrección, el planificador admitió los 63
  archivos con historial vacío. Una comprobación adicional con las sumas de
  verificación de `main` dejó únicamente 0063 pendiente y con el historial
  completo no quedaron pendientes.
- `npm test -w backend` aprobó 851 pruebas. Pasaron los tipos de fuentes y de
  las pruebas enfocadas de migraciones y consentimiento. El chequeo global
  de pruebas detectó marcadores de conflicto en nueve archivos de integración.
- Estas comprobaciones no ejecutaron SQL. Migración real, integración, E2E y
  build siguen pendientes de ejecución manual.

## Corrección de conflictos de integración de HU-57

- Se reprodujo TS1185 en nueve archivos de pruebas del backend, diez del
  frontend y dos de E2E. Se conservaron la preparación del padrón, el
  consentimiento de prueba y los casos de eliminación de sesiones.
- Las primeras pruebas enfocadas detectaron dos registros académicos con el
  contrato anterior y una ruta de demo sin bloqueo legal. Se actualizaron los
  datos de prueba y se comprobó el bloqueo de perfil académico, notificaciones
  y cambio de contraseña temporal hasta aceptar los textos vigentes.
- Se recuperaron el padrón y la publicación sintética en la preparación de
  `gestioncapa_e2e`. El escenario de primer ingreso en demo exige las dos
  decisiones antes de cambiar una contraseña temporal.
- `npm test` aprobó 851 pruebas de backend, 245 de frontend y 8 del servidor
  web. Pasaron `npm run typecheck -w backend` y `tsc -p … --noEmit` para la
  aplicación, la configuración de Vite y E2E. El lint del frontend terminó
  sin errores y con tres advertencias en archivos sin cambios.
- Se mantienen pendientes la migración real, integración, E2E, revisión visual
  y build manual. La publicación requiere el texto aprobado por el CPPP.

## Seguimiento de integración de cuenta y cierre de sesión

- CI aprobó 622 de 624 casos antes del ajuste. En HU-28, la identidad de
  Google usada para cambiar el correo carecía de aceptación vigente (403).
  La prueba ahora prepara el consentimiento con `inyectarConLegal` en la
  instancia de Google y mantiene la expectativa de respuesta 202.
- En B5/B9, el JWT de prueba sin vencimiento impedía revocar la sesión (401).
  Ahora se firma con `env.JWT_EXPIRES_IN` y se verifica que el instructor
  siga pendiente antes del cierre (204) y que el token quede revocado (401).
- Se reprodujeron ambos rechazos con Fastify en memoria y se comprobó la
  autorización con las precondiciones corregidas. Pasaron los tipos del
  backend y sus 851 pruebas unitarias. Falta repetir la integración en CI
  con PostgreSQL y Redis para confirmar los dos casos completos.
