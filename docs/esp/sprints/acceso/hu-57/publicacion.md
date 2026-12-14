# Publicación de HU-57 tras conciliar las ramas

El flujo vigente usa `versionesLegales`, `politicaLegal` y `aceptacionesLegales`.
La migración remota `0052-consentimientoVersionado.sql` se conserva sin cambios
para respetar el historial; sus tablas no son la fuente de la política vigente.
La nueva migración legal local se renumeró de 0049 a
`0053-consentimientoLegal.sql`, pues 0049 pertenece a recuperación y perfil.
No se ejecutaron migraciones durante esta conciliación.

El operador debe aplicar las migraciones pendientes manualmente. Después debe
revisar el paquete descrito en [SPEC.md](SPEC.md) y usar
`npm run legal:publicar -w backend -- <archivo.json>` con una aprobación real
CPPP del texto exacto. [publicacion.ejemplo.json](publicacion.ejemplo.json)
es un borrador que no se puede activar como aprobado.

No ejecutar las instrucciones SQL del flujo anterior sobre
`documentosConsentimiento`: no activan el paquete legal vigente.
No se transfieren ni inventan aceptaciones entre ambos modelos.
Integración, E2E y build siguen pendientes de ejecución manual.
