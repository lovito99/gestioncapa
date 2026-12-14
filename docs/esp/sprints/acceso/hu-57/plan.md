# HU-57 · Plan verificable

Estado: aprobado mediante «implementa», implementación preparada. Integración/E2E
reservados al usuario; [evidencia y pendientes](todo.md). [Borrador solicitado](borradorLegal.md).

## Estrategia

Una sola capacidad: consentimiento versionado con lectura y control de acceso.
Primero fijar contrato/evidencia persistida y resolver la publicación concurrente;
luego conectar alta y sesiones; finalmente UI, demo y regresiones. Reutilizar pg,
Zod, transacciones, auth y componentes actuales. No instalar dependencias.

El desglose siguiente conserva los archivos **previstos** al aprobar; las ubicaciones
efectivas y ajustes están registrados al final y en todo.md. Las rutas de capas
son relativas a `backend/src`; las pruebas a `backend/test`, salvo prefijo frontend
o e2e. Mantener cada incremento en unos 3–5 archivos; dividir wiring/adaptación de
pruebas si se supera ese tamaño. No mezclar otros cambios locales.

Bloqueos comunes: aprobación de SPEC/plan antes del código; autorización independiente
para ejecutar migraciones, seeds, fixtures, servicios o E2E. Se puede desarrollar
con textos sintéticos de prueba; el borrador institucional sin aprobar jamás se
activa como versión de producción. La publicación final depende de CPPP y del usuario.

## Incrementos y trazabilidad

### T57-01 · Fijar el paquete y el contrato editorial

- Requisito/BDD: C57-01/02/07, B1/B2/B7. Depende de aprobación de SPEC/plan.
- Archivos: `SPEC.md`, `borradorLegal.md`, `todo.md`; ningún código productivo.
- Mínimo/reuso: resolver dos casillas, paquete nuevo ante cambio de cualquier texto,
  cuentas históricas sin backfill y publicación operativa. Reutilizar borrador y
  referencia normativa; registrar lo confirmado por CPPP y lo pendiente.
- Verificación/evidencia: matriz de campos editoriales, versiones y aprobación;
  texto definitivo sin marcadores antes de publicación. Su ausencia no bloquea
  pruebas con contenido sintético claramente identificado.

### T57-02 · Persistir paquetes y evidencia sin reescribir el historial

- Requisito/BDD: C57-02/06/07, B2/B6/B7. Depende de T57-01.
- Archivos: nueva migración aditiva `NNNN-consentimientoLegal.sql` (numerar al
  implementar), `entities/legal/legal.ts`, `repositories/legal/legalRepository.ts`,
  `test/integracion/legal.test.ts`.
- Mínimo/reuso: versiones inmutables, fila vigente estable y aceptación única por
  usuario/revisión; hora servidor timestamptz y proyección Lima. Reutilizar
  `conTransaccion`, FK y UNIQUE; mantener `auditoriaRegistro` y sus filas anteriores.
- Verificación/evidencia: en BD aislada autorizada, aplicar sobre historial actual
  con cuentas/auditoría anteriores y comprobar conservación y segunda ejecución
  al día; rechazo de duplicados, rollback de evidencia y marca de tiempo original.
  Registrar SQL aplicado/estado; no editar migraciones históricas.

### T57-03 · Publicar un paquete aprobado de forma atómica

- Requisito/BDD: C57-06/07/08, B6/B7/B8. Depende de T57-02 y artefacto sintético
  para tests; publicación institucional bloqueada hasta aprobación CPPP.
- Archivos: `dto/legal/publicacionLegalDto.ts`, `services/legal/publicacionLegalService.ts`,
  `scripts/publicarLegal.ts`, `test/publicacionLegal.test.ts`; extender repositorio
  de T57-02 en incremento separado si hace falta.
- Mínimo/reuso: comando operativo con ruta de artefacto, referencia de aprobación,
  contenido/versión/huellas calculadas con crypto y validación Zod. Bloqueo exclusivo
  de fila vigente, versión nueva y activación en transacción; repetición idéntica
  idempotente y colisión de contenido rechazada. No crear editor web ni publicar el borrador.
- Verificación/evidencia: unitarias con archivos temporales sintéticos, y carrera
  publicación/aceptación en integración autorizada. Sin activación parcial, versión
  antigua reactivada en silencio ni secretos en salida. Comando de publicación de
  producción solo se prepara para revisión; no se ejecuta por aprobar código.

### T57-04 · Definir lectura y aceptación propia en el dominio

- Requisito/BDD: C57-01/02/05/06/08/09, B1/B2/B5/B6/B8/B9. Depende de T57-02.
- Archivos: `dto/legal/legalDto.ts`, `services/legal/legalService.ts`,
  `controllers/legal/legalController.ts`, `test/legalService.test.ts`.
- Mínimo/reuso: contratos de SPEC, lectura pública de vigente/histórico publicado,
  aceptación estricta del sujeto JWT, ambos true y revisión vigente comprobada bajo
  bloqueo compartido; primera fecha estable al repetir. ErrorAplicacion y formato
  uniforme actuales. No aceptar fecha, texto ni identidad del cuerpo.
- Verificación/evidencia: pruebas de estados vacíos, formato, revisión obsoleta,
  acceso ajeno, no disponible y errores; unitarias no prueban persistencia y se
  complementan con T57-02/05. Dejar documentados status/códigos exactos.

### T57-05 · Componer las rutas y probar HTTP con BD

- Requisito/BDD: C57-01/02/06/07/08/09, B1/B2/B6/B7/B8/B9. Depende de T57-03/04.
- Archivos: `routes/legal.routes.ts`, `app.ts`, `plugins/permisos.ts`,
  `test/integracion/legal.test.ts`, `docs/API.md`.
- Mínimo/reuso: raíz de composición con pool/config existentes y matriz explícita
  para lectura pública y aceptación autenticada. Fijar no-store en estado/decisiones.
- Verificación/evidencia: API directa con PostgreSQL/Redis aislados autorizados;
  pruebas de dos titulares, reenvío concurrente, conflicto de publicación y 503.
  Cuenta exacta de filas y primera hora; ninguna ruta nueva sin permisos declarados.

### T57-06 · Integrar evidencia con el alta clásica

- Requisito/BDD: C57-01/02/06, B1/B2/B6. Depende de T57-05.
- Archivos: `dto/auth/authDto.ts`, `services/auth/authService.ts`,
  `repositories/auth/usuariosAuthRepository.ts`, `entities/auth/usuarioPublico.ts`,
  `test/integracion/registro.test.ts`; adaptar unitarias en otro incremento si crece.
- Mínimo/reuso: preservar campos anteriores, añadir `aceptaTerminos` y `revisionLegal`
  obligatorios y transportar la decisión hasta la transacción, sin desecharla en
  destructuring. Alta+auditoría+aceptación se confirman juntas; rol y respuesta actuales.
- Verificación/evidencia: API sin casillas/versión no crea nada; éxito guarda revisión
  y Lima, duplicado no genera evidencia huérfana; fallo de evidencia revierte cuenta.
  Documentar incompatibilidad intencional del cuerpo antiguo, sin aceptación implícita.

### T57-07 · Integrar alta Google sin alterar el protocolo

- Requisito/BDD: C57-01/02/04/06/09, B1/B2/B4/B6/B9. Depende de T57-06.
- Archivos: `controllers/auth/authGoogleController.ts`, `services/auth/authGoogleService.ts`,
  `repositories/auth/identidadesGoogleRepository.ts`, `test/integracion/legalGoogle.test.ts`.
- Mínimo/reuso: esquema Google deriva del registro actualizado; transportar decisión
  y revisión hasta crear usuario/vínculo/evidencia en la misma transacción. Conservar
  correo verificado, PKCE, consumo de intento, plazos y colisiones de HU-41.
- Verificación/evidencia: proveedor controlado y cuentas sintéticas, sin Google/SMTP
  reales. Aceptación inválida u obsoleta no deja usuario ni vínculo. Acceso vinculado,
  primera vinculación y retorno por verificación de correo pasan luego por `/me`.
  No depender de `authGoogle.test.ts` o servidor de Google locales ignorados: preparar
  fixture versionable propio/adaptar uno versionable existente al implementar.

### T57-08 · Exigir la versión vigente por petición privada

- Requisito/BDD: C57-04/05/08/09, B4/B5/B8/B9. Depende de T57-05/07.
- Archivos: `plugins/autorizacion.ts`, `plugins/permisos.ts`, `routes/auth.routes.ts`,
  `test/autorizacion.test.ts`, `test/integracion/legal.test.ts`.
- Mínimo/reuso: después de autenticar/revocar y validar rol actual, consultar política
  vigente/evidencia para AGREMIADO e INSTRUCTOR. Excepciones exactas de SPEC, sin
  prefijos de bypass ni datos de consentimiento solo en token o Redis.
- Verificación/evidencia: misma credencial pasa antes y recibe 403 legal después de
  publicar; aceptar habilita siguiente operación. ADMIN y públicos no se bloquean;
  cuenta inactiva/revocada sigue rechazada. Lectura, `/me`, aceptación propia y logout
  funcionan sin bucle. Petición ya autorizada puede completar, conforme a SPEC.

### T57-09 · Proyectar estado legal en la comprobación de sesión

- Requisito/BDD: C57-04/05/08, B4/B5/B8. Depende de T57-08.
- Archivos: `controllers/auth/authController.ts`, `services/auth/authService.ts`,
  composición `routes/auth.routes.ts` y pruebas enfocadas de auth/legal.
- Mínimo/reuso: añadir `consentimiento` a `/auth/me` preservando `user`/`usuario`;
  ADMIN no aplicable, históricos pendientes y no disponible explícito. Mantener
  contratos de sesión/login/continuación Google; no convertir una sesión en Promise
  sin esperar ni introducir un segundo formato de token.
- Verificación/evidencia: tests del DTO/salida por estado y regresión login/logout/me;
  ningún error legal se confunde con 401 ni se muestra historial ajeno.

### T57-10 · Lectura pública de textos versionados

- Requisito/BDD: C57-03/07/08/10, B3/B7/B8/B10. Depende de T57-05.
- Archivos: `frontend/src/types/legal.ts`, `frontend/src/servicios/legal.ts`,
  `frontend/src/paginas/legal/TextoLegalPagina.tsx`, `frontend/src/rutas.tsx`,
  prueba UI enfocada.
- Mínimo/reuso: `PaginaPublica`, Boton/Alerta/Estados y estilos actuales; términos
  y privacidad con versión identificable, lectura histórica publicada y errores
  reintentables. Texto escapado por React, sin librería de HTML/Markdown ni instalar Astryx.
- Verificación/evidencia: lectura sin login, revisión no publicada/inexistente y 503;
  teclado, títulos, legibilidad y cuatro anchos de SPEC. Lectura no crea evidencia.

### T57-11 · Enlazar pie y ambos detalles del curso

- Requisito/BDD: C57-03/10, B3/B10. Depende de T57-10.
- Archivos: `frontend/src/components/layout/PiePagina.tsx`,
  `frontend/src/paginas/cursos/PaginaPublicaCursoPagina.tsx`, `DetalleCursoPagina.tsx`
  en la misma carpeta, y prueba de enlaces.
- Mínimo/reuso: enlace local explícito «Términos y condiciones» y acceso al texto de
  datos, en pie y detalle, incluidos alias público y variantes por rol. Mantener
  datos institucionales e inscripción/cobro fuera de cambios ajenos.
- Verificación/evidencia: enlaces resuelven la lectura vigente sin login, preservan
  datos del formulario al abrirlos y funcionan con teclado. Comprobar real y demo.

### T57-12 · Solicitar decisiones explícitas en el formulario compartido

- Requisito/BDD: C57-01/02/06/08/10, B1/B2/B6/B8/B10. Depende de T57-06/07/10.
- Archivos: `frontend/src/lib/registro.ts`, `types/api.ts`, `paginas/RegistroPagina.tsx`,
  `servicios/authGoogle.ts` bajo frontend/src, y prueba enfocada de registro.
- Mínimo/reuso: React Hook Form/Zod y formulario clásico/Google actual; incluir revisión
  que se mostró y ambas casillas desmarcadas. Enlace y casilla con interacción separada,
  errores asociados. Ante 409 de versión recargar y reiniciar solo decisiones, sin
  perder datos personales escritos ni sustituir el correo fijado por Google.
- Verificación/evidencia: false/omitido bloquea, cuerpo incluye revisión exacta y
  dos true solo tras acción; revisar foco, red, cambio de versión y clic en enlace.

### T57-13 · Estado legal fiable en el frontend

- Requisito/BDD: C57-04/05/08/09, B4/B5/B8/B9. Depende de T57-09/12.
- Archivos: `frontend/src/servicios/auth.ts`, `auth/contexto.ts`, `auth/AuthContext.tsx`,
  `lib/api.ts` y prueba de estado/sesión.
- Mínimo/reuso: TanStack Query y Axios existentes; exponer pendiente/no disponible,
  refrescar al iniciar/aceptar/foco y tratar el 403 por código. Evitar fallback a
  usuario obsoleto como permiso legal, limpiar datos privados cuando cambie titular.
- Verificación/evidencia: caché Infinity previa, otra pestaña, publicación con JWT
  abierto, error de red y cambio de usuario; sin bucle a login ni privados habilitados
  por estado local falso. No se cambia almacenamiento de credenciales en esta historia.

### T57-14 · Renovación con salida y retorno seguro

- Requisito/BDD: C57-04/05/08/10, B4/B5/B8/B10. Depende de T57-10/13.
- Archivos: `frontend/src/paginas/legal/AceptarCondicionesPagina.tsx`,
  `auth/RutaProtegida.tsx`, `rutas.tsx` y prueba UI/E2E enfocada.
- Mínimo/reuso: página completa con textos/enlaces, dos casillas, aceptar/continuar
  y cerrar sesión HU-02; guard de UI sin permitir contenido privado pendiente.
  Retorno validado local en estado de navegación usando utilidades existentes.
- Verificación/evidencia: contraseña, Google existente/vinculado/alta, sesión restaurada,
  rechazo/salida, revisión que vuelve a cambiar y destino externo manipulado. No
  ocultar acceso al texto o al canal de derechos ni guardar tokens de QR en evidencia.

### T57-15 · Alinear el modo demo sin confundirlo con la BD

- Requisito/BDD: C57-01/03/04/05/08, B1/B3/B4/B5/B8. Depende de T57-12/14.
- Archivos: `frontend/src/mocks/legal.ts`, `mocks/handlers.ts`, `mocks/legal.test.ts`.
- Mínimo/reuso: MSW y almacenamiento demo actual; versiones sintéticas, aceptación
  por usuario y nueva revisión que exige renovar; contratos/códigos iguales a API.
  Mantener Google demo deshabilitado y probar su alta real con proveedor controlado.
- Verificación/evidencia: Vitest/MSW y UI demo; no declarar que esta evidencia demuestra
  persistencia, unicidad o emisión real de Google.

### T57-16 · Verificar y preparar entrega manual

- Requisito/BDD: C57-01…10, B1…10. Depende de T57-02…15.
- Archivos: `e2e/prb/real/legal.spec.ts`, `e2e/prb/demo/legal.spec.ts`,
  `todo.md`, `docs/API.md`, `docs/esp/registro.md`; dividir evidencias si supera tamaño.
- Mínimo/reuso: Playwright/Node/Vitest actuales, revisión de permisos/privacidad y
  trazabilidad de criterios a resultados. Pruebas de HU-57 reproducibles sin archivos
  HU-41 ignorados; no editar ni borrar exclusiones locales ajenas.
- Verificación/evidencia: comandos autorizados abajo, evidencia real por criterio,
  SQL aditivo compatible, cuenta/vínculo/evidencia atómicos y historial preservado;
  visual y teclado en anchos de SPEC, diff sin secretos. Build manual pendiente
  hasta evidencia del usuario. Entregar Summary/Description sin ejecutar Git/publicación.

## Orden y puntos de control

T01 → T02 → T03/T04 → T05 → T06 → T07 → T08 → T09.
T10 → T11 puede seguir tras T05; T12 depende también de T06/07.
T13 → T14 → T15 → T16 cierran el flujo. Evitar trabajo paralelo sobre auth compartido
sin coordinación; no se requiere delegación de implementación por este documento.

- Control A (T02–05): versión inmutable, rechazo obsoleto, publicación/aceptación
  concurrentes y rollback demostrados antes de enganchar el guard a todas las rutas.
- Control B (T06–09): clásico/Google e inactividad/revocación preservados; cuenta
  histórica pendiente, ADMIN no bloqueado, excepciones exactas sin bypass.
- Control C (T12–16): UI/backend/demo alineados y los diez criterios con evidencia.
  No dar por verificada persistencia a partir de tipos, mocks o descubrimiento de tests.

## Comandos de verificación previstos

Revisar scripts/hooks y disponibilidad de npm ≥11/Node ≥24 antes de usarlos.
Runtime consultado: Node 24.15.0, npm 9.2.0; no se actualiza nada durante planificación.
Los nombres `legal...test` siguientes son propuestos y aún no existen.

```bash
npm run typecheck -w backend
npm exec -w frontend -- tsc -p tsconfig.app.json --noEmit
npm exec -w backend -- node --import tsx --test test/legalService.test.ts test/legalHttp.test.ts test/legalGoogleService.test.ts test/authService.test.ts
npm exec -w frontend -- vitest run src/mocks/legal.test.ts
npm run lint -w frontend
git diff --check
```

Solo con autorización y PostgreSQL/Redis aislados, tras revisar fixtures/hooks:

```bash
NODE_ENV=test npm exec -w backend -- node --import tsx --test --test-concurrency=1 test/integracion/legal.test.ts test/integracion/registro.test.ts test/integracion/legalGoogle.test.ts
npm exec -- playwright test --config playwright.real.config.ts e2e/prb/real/legal.spec.ts
npm exec -- playwright test e2e/prb/demo/legal.spec.ts
```

La integración actual de registro migra y escribe/borra datos; una prueba altera
temporalmente una restricción para demostrar rollback. Playwright real ejecuta
`e2e:prep` y puede preparar/limpiar la BD E2E. Inspeccionar ese script y la
configuración demo de nuevo antes de ejecutar, sin usar servicios/datos habituales.
No ejecutar `npm run verificar`, ningún build ni frontend `typecheck` con `tsc -b`.
La validación visual no está ejecutada por existir este plan; Chrome DevTools MCP
no figura entre las herramientas habilitadas, se prevé Playwright existente.

## Publicación y riesgos

El borrador generado, el diseño y las pruebas no sustituyen aprobación CPPP.
Antes de activar: texto íntegro final y referencia, política de conservación y
derechos, migración ensayada, regresiones, builds manuales y aprobación de publicación.
La activación debe coordinar backend/frontend/MSW: el cuerpo antiguo de alta queda
rechazado a propósito y las cuentas históricas serán requeridas a aceptar.
Sin paquete vigente el diseño falla cerrado para afectados; no desplegar una
activación incompleta que deje a todos sin posibilidad de aceptar. Los servicios
ya autorizados en curso no se revierten por el guard.

Un retorno de código no debe reactivar versiones antiguas ni borrar las evidencias.
Preparar artefacto de retorno compatible con esquema y guard antes de publicar.
Operaciones Git, migración/publicación productiva y builds quedan a cargo del usuario;
no se recomienda una versión numérica ni se modifica la versión npm de package.json.

## Ajustes de implementación y ejecución

- Migración nueva `0049-consentimientoLegal.sql`, sin textos publicados ni backfill.
  Se añadió `legal:publicar` a backend/package.json; no se cambió ninguna versión npm.
- La prueba de publicación se consolidó en `legalService.test.ts`; se añadieron
  `legalHttp.test.ts` y `legalGoogleService.test.ts` para guard y plazo de reintento.
- `backend/test/legalFixtures.ts` establece explícitamente la precondición legal
  de 28 suites históricas, sin editar sus aserciones ni el guard. Los dos tests
  nuevos de integración HU-57 no usan ese inyector: comprueban rechazos reales.
  El script E2E prepara historial sintético únicamente tras su guarda existente de
  `NODE_ENV=test` y `DB_NAME=gestioncapa_e2e`; no afecta al seed de producción.
- MSW extendió sus helpers de acceso (cursos, asistencia, historial, pagos y certificados)
  para responder al cambio legal sin sustituir controles de rol. El historial demo
  se comparte entre pestañas para leer una versión recién publicada en otra ventana.
- Revisión adversarial local: corregido el TTL de Google al recuperar identidad
  tras 409/503 legal; se preserva la expiración original, sin ampliar el intento.
  El usuario descartó segunda revisión externa.
- El usuario reservó integración/E2E para ejecución manual. No se aplicó migración,
  ni se arrancaron servicios ni se ejecutaron estos comandos. Build y aprobación CPPP
  siguen pendientes. El ejemplo `publicacion.ejemplo.json` es un BORRADOR rechazado por el CLI.
