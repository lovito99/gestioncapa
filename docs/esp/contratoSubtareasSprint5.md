# Contrato que el frontend espera del backend: subtareas del Sprint 5

Las demás historias del Sprint 5 ya están implementadas de extremo a extremo. Queda pendiente HU-21.

La pantalla funciona con la simulación (MSW, `VITE_USE_MOCKS=true`). Con la API real queda oculta
hasta que el backend implemente la historia y se compile el frontend con `VITE_SEDES=true`.
La referencia ejecutable está en `frontend/src/mocks/sedes.ts` y los tipos en
`frontend/src/servicios/sedes.ts`. Rutas bajo `/api`; errores `{ code, message, fields? }`.

| Historia | Método y ruta | Permiso | Cuerpo | Errores propios |
| --- | --- | --- | --- | --- |
| HU-21 | `GET, POST /sedes`, `PUT /sedes/:id` | `ADMIN` (lectura: sesión) | `nombre, provincia, activa` | 409 `SEDE_DUPLICADA`, `SEDE_CON_SESIONES` |
| HU-21 | Reportes | `ADMIN` | filtro `sedeId` | — |
