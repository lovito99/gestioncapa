# Plan de HU-65

1. Probar el cierre explícito y automático con PostgreSQL y la API de cursos.
2. Reutilizar la transacción de HU-16 para validar asignación, padrón, cupo,
   condiciones comerciales y auditoría. Probar roles y concurrencia.
3. Integrar la justificación de faltas anteriores y el cálculo de asistencia.
4. Conectar las pantallas y la simulación. Verificar en Playwright y ejecutar
   `npm test`, `npm run typecheck` y `npm run e2e:tipos`.
