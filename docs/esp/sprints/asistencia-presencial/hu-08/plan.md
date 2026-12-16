# HU-08 · Plan verificable

Estado: aprobado junto con [SPEC.md](SPEC.md) mediante «implementa».
[Tareas y evidencia](todo.md). Implementación preparada; integración y cobertura
real serán ejecutadas manualmente por el usuario, según su decisión expresa.

## Estrategia y dependencias

Conservar UNIQUE, inserción compartida, transacciones, firmas y contratos.
Primero asegurar aislamiento y obtener línea base; luego verificar atomicidad
rotatoria y compartida; finalmente cerrar cobertura de HU-39 y demostrar el umbral.
No atribuir un fallo de prueba o configuración a un defecto de producción sin
localizar su causa. No cambiar SQL o comportamiento solo para aumentar cobertura.

Secuencia: aprobación → T08-01 → T08-02 → T08-03 → control de atomicidad →
T08-04 → T08-05 → T08-06 → control final. Se trabaja secuencialmente por el pool,
Redis, reloj y fixtures compartidos. Un archivo nuevo no depende de tests ignorados.
Las pruebas nuevas versionables están autorizadas; no se modifica la exclusión local.

## T08-01 · Preparar verificación aislada y línea base

- Requisito/aceptación: R3/R4, B5/B6; confirmar destino desechable antes de escribir,
  inventariar los 15 archivos (13 ejecutables) y obtener baseline sin cambiar umbrales.
- Capas/archivos: `backend/test/integracion/asistenciaModulo.test.ts` (nuevo),
  `backend/test/integracion/asistenciaFixtures.ts` (nuevo, si la preparación lo necesita),
  `todo.md`. No crear servicios ni infraestructura desde las pruebas.
- Reutilización: `buildApp`, autenticación real, fixtures existentes como referencia,
  `migrar`/`sembrarUsuarios` únicamente si se autoriza su ejecución en el entorno aislado.
- Implementación mínima futura: fixture sintético propio, identificación explícita
  del entorno de prueba antes de hooks con escritura y limpieza por IDs propios;
  cierre de app/pool/Redis en `finally`/hooks incluso tras fallo. No copiar limpieza
  por prefijos del test local ni escribir PDF/token en disco.
- Verificación: revisar destinos sin revelar credenciales, Node/npm y pre/post scripts;
  ejecutar suites actuales enfocadas y cobertura actual solo con autorización;
  registrar exit code, conteo de tests, tres porcentajes y lista de archivos del reporte.
- Terminación: baseline registrada con comando, runtime, destino anonimizado y
  explicación de archivos de tipos/sin cargar; fallos conservados como tales.
- Dependencias/bloqueos: aprobación de SPEC/plan, entorno aislado disponible,
  autorización de migraciones/seeds/fixtures/limpieza/Redis, npm ≥11 preparado por
  usuario. No arrancar Compose ni crear BD ni instalar paquetes por inferencia.

## T08-02 · Fortalecer la carrera rotatoria existente

- Requisito/aceptación: R1/R2, B1/B3/B4; cinco solicitudes producen un único ganador
  y los perdedores preservan marca y contrato, sin bloquear pares independientes.
- Capas/archivos: `backend/test/integracion/asistencia.test.ts`, helper de fixtures
  si hace falta y `todo.md` (hasta tres archivos).
- Reutilización: MAR-01/02/03/06/07, `app.inject`, reloj sustituible y consultas reales.
- Implementación mínima futura: fortalecer MAR-03 con códigos individuales,
  equivalencia de hora, count del par, id/actor/origen persistidos; al menos tres
  rondas en fixtures nuevos, reloj fijo restaurado y barrera de inicio común.
  Afirmar independencia entre participantes y clases, además de repetición posterior.
  Si se usa bloqueo para observar espera, identificar conexiones propias y limitarla;
  no introducir sleeps arbitrarios ni usar bloqueos globales como evidencia única.
- Verificación: desde raíz,
  `npm exec -w backend -- node --import tsx --test --test-concurrency=1 test/integracion/asistencia.test.ts`.
  Medir contratos y BD, no solo status ni conteo de tests.
- Terminación: evidencia de cada ronda, ganador no prefijado, perdedores con código
  correcto, una fila y datos originales; MAR-06/07 conservados. Registrar si no hay
  rojo nuevo porque la implementación ya cumple; no introducir un defecto artificial.
- Dependencias/bloqueos: T08-01; un defecto de producción exige registrar diagnóstico
  y revisar alcance antes de modificar servicios/repositorios.

## T08-03 · Verificar unicidad entre métodos

- Requisito/aceptación: R1/R2/R3, B2/B3/B5; rotatorio, QR personal y DNI comparten
  una marca por par, con permisos actuales y sin alterar la hora del ganador.
- Capas/archivos: nueva `backend/test/integracion/asistenciaModulo.test.ts`, helper
  opcional `asistenciaFixtures.ts` y `todo.md`.
- Reutilización: helper SQL `insertarAsistencia`, casos del test local de HU-39 como
  referencia funcional; no importar ni editar `asistenciaPuerta.test.ts`.
- Implementación mínima futura: fixture con administrador/encargado y agremiado
  inscrito, QR personal/rotatorio válidos; tres peticiones concurrentes y al menos
  tres rondas nuevas. Comprobar count exacto, códigos duplicado y correlación del
  `created_by`/`origen`/hora/id con el ganador; puerta usa details y rotatorio su
  mensaje actual. Reenvío posterior no modifica la marca. No exigir ganar a un método.
- Verificación:
  `npm exec -w backend -- node --import tsx --test --test-concurrency=1 test/integracion/asistenciaModulo.test.ts`.
- Terminación: carrera y reenvío con una fila, valores correlacionados y ausencia
  de acceso ajeno; tipos de la nueva suite correctos.
- Dependencias/bloqueos: T08-02; excepción de pruebas versionables ya confirmada.

## Control de atomicidad

Revisar R1/R2 y resultados de T08-02/03 antes de añadir casos por cobertura.
Una prueba con PostgreSQL real demuestra persistencia; una prueba unitaria en memoria
solo respalda lógica. Fallos inesperados: reproducir, aislar capa y registrar causa.

## T08-04 · Completar cobertura funcional de HU-39

- Requisito/aceptación: R3/R4, B5/B6; rutas, servicios, DTO, repositorios y provider
  presentes en el inventario, con casos significativos de éxito, rechazo y vacío.
- Capas/archivos: `asistenciaModulo.test.ts`, `asistenciaFixtures.ts` y, solo si
  hacen falta ramas de lógica aislada, `backend/test/asistenciaModuloService.test.ts`
  (nuevo), más `todo.md`. Máximo cuatro archivos por incremento; dividir si crece.
- Reutilización: factory de servicios, Fastify real, política de acceso compartida,
  consultas y casos existentes de HU-39. El PDF se genera con dependencias actuales.
- Implementación mínima futura: cubrir delegación/reasignación, cuenta inactiva,
  QR personal inválido, matrícula/acceso no elegible, sesión virtual/cancelada,
  curso cerrado y QR rotatorio apagado; búsqueda exacta y privacidad; conteos/recientes
  vacíos; credencial propia, estable y distinta entre titulares; nulos de DNI y
  próxima sesión; descarga privada y PDF parseable; rectificación permitida y
  rechazada con auditoría. Probar el límite de búsqueda con almacén aislado sin
  deshabilitarlo. Seleccionar por brechas observadas del reporte, evitando duplicar
  pruebas existentes o probar detalles de implementación sin significado funcional.
- Verificación: nueva integración enfocada; unitarias nuevas si existen; lectura de
  PDF con `pdf-lib` ya declarado para comprobar contenido/formato. No rediseñar PDF.
  No se entrega un PDF al usuario: es verificación funcional del provider, sin cambio
  visual que requiera navegador ni cámara.
- Terminación: matriz B5 y reporte de ramas actualizado, fallos de permisos sin
  escritura ni exposición de DNI completo/token en evidencia.
- Dependencias/bloqueos: control de atomicidad; mismos servicios y autorizaciones
  de T08-01. No usar nuevos paquetes, mocks de PostgreSQL como prueba de persistencia
  ni desactivar comprobaciones para mejorar porcentajes.

## T08-05 · Hacer reproducible el comando de cobertura

- Requisito/aceptación: R4, B6/B7; comando único termina 0 con ≥60 % por métrica,
  inventario completo y prueba negativa del umbral termina no cero.
- Capas/archivos: `backend/package.json`, `docs/esp/asistencia.md` para aclarar su
  sección de cobertura/historia antigua, `todo.md`; fixture negativo temporal fuera
  del repo. No modificar `.github/workflows/calidad.yml` inicialmente.
- Reutilización: script de cobertura Node actual y paso CI que ya lo llama.
- Implementación mínima futura: mantener flags include y thresholds=60; añadir
  `test/integracion/asistenciaModulo.test.ts` y unitarias de asistencia pertinentes
  a la selección existente, con `--test-concurrency=1`. Ningún archivo ignorado en
  la selección explícita. Mantener comparación del inventario ejecutable contra el
  reporte; si falta un archivo, corregir la ruta de carga/caso funcional, no excluirlo.
- Verificación: `npm run test:cobertura -w backend` con entorno aislado preparado.
  Para B7 usar un fixture temporal autónomo con rama/función sin ejecutar y opciones
  `--experimental-test-coverage --test-coverage-lines=60 --test-coverage-branches=60
  --test-coverage-functions=60`; documentar comando exacto/exit code de ese ensayo.
  No cambiar el script del proyecto a 100 ni editar producción para fabricar rojo.
- Terminación: reporte completo, porcentajes y dos exit codes, comando documentado
  reproducible desde copia limpia; ninguna supresión ni umbral reducido.
- Dependencias/bloqueos: T08-04; si el runtime V8 reporta rutas distintas por tsx,
  resolver y documentar mapeo sin sacar archivos del alcance aprobado.

Selección mínima propuesta para el valor de `test:cobertura` en `backend/package.json`
(texto para revisión, no cambio aplicado):

```text
node --import tsx --experimental-test-coverage --test-coverage-include="src/*/asistencia/*.ts" --test-coverage-include="src/routes/asistencia.routes.ts" --test-coverage-lines=60 --test-coverage-branches=60 --test-coverage-functions=60 --test --test-concurrency=1 test/asistenciaService.test.ts test/integracion/asistencia.test.ts test/integracion/asistenciaModulo.test.ts
```

Añadir `test/asistenciaModuloService.test.ts` solo si se crea en T08-04; no
referenciar un archivo inexistente. Si los casos significativos aún no alcanzan
el umbral, completar las brechas del reporte manteniendo el alcance, sin reducirlo.

## T08-06 · Revisar y entregar evidencia

- Requisito/aceptación: R1–R4, B1–B7 trazables, sin declaraciones de pruebas no
  ejecutadas ni dependencias locales ocultas.
- Capas/archivos: `SPEC.md`, `plan.md`, `todo.md`, manifiesto si cambia estado.
- Reutilización: revisión de calidad/seguridad y versionado manual del proyecto.
- Implementación mínima futura: registrar comandos/resultados e incidencias,
  verificar diff limitado, nombres sin guiones bajos y ausencia de datos sensibles.
  Mantener preguntas/resoluciones y separar evidencia histórica de la nueva.
- Verificación: `npm run typecheck -w backend`, unitarias afectadas, cobertura final
  y `git diff --check`; no repetir suites sin un cambio/fallo que lo justifique.
  Revisar que no se añadieron scripts de build indirectos ni archivos ignorados.
- Terminación: todos los criterios con evidencia o pendientes explícitos; Summary
  y Description solo del trabajo realizado. Build manual pendiente del usuario tras
  código, sin afirmar aprobación. No commit/tag/push/merge/PR ni cambio de versión.
- Dependencias/bloqueos: T08-05. Publicación, cámara física, E2E y carga distribuida
  quedan fuera del alcance y no condicionan estos criterios backend.

## Preguntas y permisos antes de ejecutar

1. SPEC y plan aprobados. No hay preguntas funcionales pendientes.
2. El usuario reservó integración para ejecución manual. Debe configurar BD/Redis
   desechables y revisar los efectos de migraciones, seeds y limpieza antes del comando.
   No se autorizaron acciones del agente sobre infraestructura ni instalaciones.
3. npm local no satisface engines. Se verificó con Node y el TypeScript ya instalado,
   sin usar npm ni instalar nada; para la ejecución manual se mantiene npm ≥11.

Resuelto: módulo completo con HU-39 y pruebas nuevas versionables. No pendiente:
nuevas reglas de negocio, campos API o migraciones, porque no se proponen cambios.

## Ajustes acotados al ejecutar el plan

- La nueva suite exige `NODE_ENV=test` antes de escribir. El paso de cobertura de
  `.github/workflows/calidad.yml` ahora lo declara, como ya hacía integración.
  No se ejecutó el workflow ni ninguno de sus builds.
- T08-01 queda sin baseline real por la decisión manual. Las tareas de código
  continúan sin atribuirles evidencia de PostgreSQL o porcentajes inexistentes.
- Ambas suites usan `asistenciaFixtures.ts` para contar bloqueados por el PID del
  bloqueador propio, liberar conexiones y leer la misma instantánea tipada de marca.
- No se ejecuta ni se referencia la suite local ignorada de HU-39. Las pruebas nuevas
  no se han añadido al índice de Git: esa operación sigue siendo manual del usuario.
