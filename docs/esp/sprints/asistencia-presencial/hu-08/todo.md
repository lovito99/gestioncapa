# HU-08 · Seguimiento y evidencia

[Especificación](SPEC.md) · [Plan](plan.md).

## Preparación documental

- [x] Leer tarea, AGENTS raíz/sprint y documentación HU-08/HU-39.
- [x] Consultar estado, diff, historial local y exclusión de pruebas sin mutaciones Git.
- [x] Revisar SQL, transacciones, servicios, rutas, permisos, suites, scripts y CI.
- [x] Consultar documentación oficial y soluciones reutilizables con investigador de solo lectura.
- [x] Confirmar con el usuario cobertura de todo el módulo actual, incluida HU-39.
- [x] Confirmar excepción para pruebas nuevas versionables sin tocar pruebas locales ignoradas.
- [x] Redactar SPEC, plan y tareas enlazados desde el sprint provisional existente.
- [x] Obtener aprobación expresa de especificación y plan mediante «implementa».
- [x] Consultar autorización de entorno: el usuario eligió ejecutar integración manualmente.
- [ ] Preparar manualmente BD/Redis desechables y npm ≥11 antes de integración/cobertura.

## Implementación preparada y verificación pendiente

- [x] T08-01 · Preparar guardas, fixtures propios, limpieza por IDs e inventario.
- [ ] T08-01 · Obtener baseline real PostgreSQL/Redis (B6), reservado al usuario.
- [x] T08-02 · Fortalecer MAR-03 con tres rondas de cinco solicitudes y datos del ganador.
- [x] T08-02 · Sustituir detección global de espera por el PID propio en MAR-06/07.
- [ ] T08-02 · Ejecutar B1/B3/B4 contra PostgreSQL real.
- [x] T08-03 · Preparar tres rondas rotatorio/personal/DNI y reenvíos conservando la marca.
- [ ] T08-03 · Ejecutar B2/B3; control de atomicidad con evidencia de persistencia.
- [x] T08-04 · Añadir unitarias y suite HTTP/BD versionable de puerta/credencial/PDF.
- [x] T08-04 · Unitarias: errores, permisos, vacíos, conflictos y rectificación, 23/23 con las anteriores.
- [ ] T08-04 · Verificar HTTP/BD de B5, incluido PDF real, acceso, búsqueda y auditoría.
- [x] T08-05 · Ampliar selección de suites manteniendo filtros y mínimos 60/60/60.
- [x] T08-05 · Demostrar rechazo por cada métrica del umbral en fixture temporal autónomo (B7).
- [ ] T08-05 · Medir cobertura completa ≥60 % y contrastar los 13 archivos ejecutables (B6).
- [x] T08-06 · Comprobar tipos, unitarias locales, diff y documentación de evidencias.
- [ ] T08-06 · Completar aceptación R1–R4 después de la ejecución manual de integración/cobertura.
- [ ] Build manual del usuario. No ejecutado por el agente.

## Evidencia de la fase documental · 13 de diciembre de 2026

| Comprobación | Resultado |
| --- | --- |
| Git al inicio | Árbol limpio; HEAD `fd54a03`; sin operaciones reservadas al usuario. |
| Runtime consultado | Node v24.15.0; npm 9.2.0, inferior al requisito ≥11 del proyecto. Sin actualización. |
| Inspección de atomicidad | UNIQUE e inserción compartida existentes; MAR-03 concurrente ya presente. No equivale a test ejecutado. |
| Inspección de cobertura | Umbrales 60/60/60 existentes; selecciona solo suite original. 15 archivos dentro del filtro, 13 ejecutables y dos solo tipos. Porcentajes actuales desconocidos. |
| Prueba local HU-39 | Ignorada por `.git/info/exclude`; no modificada ni importada desde documentación ejecutable. Nueva suite versionable autorizada por el usuario. |
| Seguridad de comandos | Integración/cobertura llaman hooks de migración/seed/limpieza; no ejecutadas ni conectadas a servicios en esta fase. |
| Revisión documental | `git diff --check` correcto; enlaces locales y espacios de los cuatro Markdown verificados con Python 3. El alias `python` no existe; no se instaló nada. Manifiesto revisado contra el formato existente. |
| Tipos, unitarias, integración, cobertura | No ejecutados; fase limitada a documentos, sin baseline funcional nueva. |
| Build | No ejecutado; no aplica al cambio documental. |

## Evidencia de implementación · 13 de diciembre de 2026

El estado inicial de esta fase contenía únicamente los documentos preparados en
el turno anterior. No se atribuyen a la implementación cambios locales previos
ni las pruebas ignoradas de HU-39. No se modificó código de producción ni SQL.

| Verificación / incremento | Comando y resultado |
| --- | --- |
| T08-01/02 · Tipos de integración inicial | Desde raíz: `node node_modules/typescript/bin/tsc -p backend/tsconfig.test.json`, salida 0 después de preparar las suites. No ejecuta hooks ni conecta a servicios. |
| T08-04 · Primer ensayo de unitarias nuevas | Desde `backend`: `node --import tsx --test test/asistenciaService.test.ts test/asistenciaModuloService.test.ts`, 21/23. Dos errores del test: `contexto(null)` lanza síncronamente y los detalles del error están en `extra.details`. La comprobación de tipos también detectó el segundo error. No fue rojo de producción. |
| T08-04 · Corrección de pruebas | Mismo comando tras corregir las aserciones: 23/23, salida 0. Se preservaron las reglas de producción. |
| T08-06 · Unitarias locales completas | Desde `backend`: `node --import tsx --test 'test/*.test.ts'`, 662/662, 37 suites, sin fallos/omitidas, salida 0. Incluye pruebas locales ya existentes; no garantiza el mismo conteo en una copia limpia de Git. |
| T08-06 · Tipos de fuente y pruebas | Desde raíz: `node node_modules/typescript/bin/tsc -p backend/tsconfig.json --noEmit` y `node node_modules/typescript/bin/tsc -p backend/tsconfig.test.json`, ambos salida 0. Tras centralizar la lectura de marcas, se repitió el segundo y pasó. |
| T08-05 · B7 negativo sin servicios | Fixture CJS temporal fuera del repo, Node 24.15.0: 1/1 test funcional pasa, cobertura 30,77 % líneas, 20 % ramas, 50 % funciones. Las tres métricas generan diagnóstico de mínimo 60 % y el proceso termina con código 1. Archivos temporales retirados automáticamente. |
| T08-06 · Revisión estática | Diff y nombres revisados; rutas SQL parametrizadas de fixtures, limpieza acotada a IDs propios y esperas filtradas por bloqueador propio. Pruebas locales ignoradas y sus exclusiones intactas. |
| Integración, cobertura completa y CI | No ejecutados por decisión expresa del usuario; no se prepararon servicios, ni se aplicaron migraciones/seeds. No hay porcentajes vigentes del módulo completo. |
| Build | Pendiente de ejecución manual. No se ejecutó ningún build ni workflow que lo incluya. |

Se usaron Node y TypeScript ya instalados directamente, equivalentes a los scripts
revisados, porque npm local es 9.2.0 y el proyecto pide ≥11. No se instaló ni actualizó
ninguna herramienta. No se observaron nuevas fallas de producto; no se inventó una
fase roja de concurrencia ni se cambiaron UNIQUE/ON CONFLICT para fabricarla.

Comando del ensayo B7, en una carpeta temporal administrada por `TemporaryDirectory`:

```text
node --experimental-test-coverage --test-coverage-include=<temporal>/fuente.cjs --test-coverage-lines=60 --test-coverage-branches=60 --test-coverage-functions=60 --test <temporal>/prueba.cjs
```

El fixture carga una función con ocho ramas no tomadas y otra función no invocada.
No se modificaron scripts ni código de producción para producir ese fallo esperado.

## Ejecución manual pendiente

Con Node ≥24, npm ≥11 y variables de un PostgreSQL/Redis desechable configuradas:

```bash
NODE_ENV=test npm run test:cobertura -w backend
```

Este comando incluye las cuatro suites de asistencia. Migra, siembra usuarios en
la original y escribe/limpia fixtures. Guardar exit code, conteos y porcentajes;
contrastar reporte con los 13 archivos ejecutables del SPEC. Si falla, conservar
el diagnóstico y revisar capa/causa; no bajar umbrales ni omitir pruebas.

La guarda `NODE_ENV=test` evita el modo de aplicación equivocado, pero no comprueba
que el servidor configurado sea desechable. Revisar destino antes de ejecutar.

## Registro futuro por incremento

Por cada tarea registrar: comando exacto y directorio, runtime, entorno anonimizado,
exit code, conteo de pruebas, escenario y resultado observable, archivos tocados y
limitaciones. Para cobertura guardar líneas/ramas/funciones, inventario del reporte y
resultado negativo del umbral. No guardar credenciales, DNI completo ni QR/token.

No marcar tareas de implementación completas por tener pruebas descubiertas,
tipos correctos o evidencia histórica. No fabricar rojo en producción cuando la
garantía ya existe. Si hay fallo, registrar reproducción/capa/causa antes de corregir.
