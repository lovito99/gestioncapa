# Publicación de HU-57 tras conciliar las ramas

El flujo vigente usa `versionesLegales`, `politicaLegal` y `aceptacionesLegales`.
La migración remota `0052-consentimientoVersionado.sql` se conserva sin cambios
para respetar el historial; sus tablas no son la fuente de la política vigente.
La migración de HU-57 es `0063-consentimientoLegal.sql`. Continúa el historial
de `main` hasta 0062 y conserva `0053-verificacionesInscripcion.sql` de HU-33.
Si una base de otra rama ya registró el consentimiento como 0053, revisar su
historial antes de migrar. No borrar filas de `schema_migrations` ni forzar
la ejecución del mismo SQL por segunda vez.

El operador debe aplicar las migraciones pendientes manualmente. Después debe
revisar el paquete descrito en [SPEC.md](SPEC.md) y usar
`npm run legal:publicar -w backend -- <archivo.json>` con una aprobación real
CPPP del texto exacto. [publicacion.ejemplo.json](publicacion.ejemplo.json)
es un borrador que no se puede activar como aprobado.

El validador rechaza los marcadores del borrador en la referencia de aprobación,
las versiones, los títulos y el contenido de ambos documentos. Esto incluye
`PENDIENTE-CPPP`, `borrador-hu57-`, `BORRADOR GENERADO` y `[CPPP:`. El operador
debe contrastar la referencia y ambos textos con la aprobación del CPPP.

No ejecutar las instrucciones SQL del flujo anterior sobre
`documentosConsentimiento`: no activan el paquete legal vigente.
No se transfieren ni inventan aceptaciones entre ambos modelos.
Integración, E2E y build siguen pendientes de ejecución manual.
