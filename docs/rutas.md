# Rutas y acceso

## Entrar en modo demo

Desde la raíz, con Node 24 y npm 11:

```bash
npm install --include=dev --include=optional
npm run dev:demo
```

Abre <http://localhost:5173/login>. Este comando usa `frontend/.env.demo`, sin
modificar tu `.env`, y no necesita backend, Postgres ni Redis.

Si ya tienes Vite abierto en 5173, detén ese servidor con `Ctrl+C` en su terminal
antes de ejecutar el modo demo. También puedes elegir otro puerto con
`npm run dev:demo -- --port 5174`.

Las [cuentas de prueba](frontend.md#31-con-datos-simulados-sin-backend) de administrador,
instructor y agremiado comparten el inicio `/inicio`. Al recargar se restablecen los
datos de MSW. Consulta también el [mapa completo por rol](frontend.md#4-rutas-por-rol).

## Mapa de pantallas

Selección de rutas de acceso y asistencia de [React Router](../frontend/src/rutas.tsx).

`id` es el identificador de la clase; en demo, por ejemplo, `c-1` o `c-3`.

| Ruta | Acceso | Pantalla |
|---|---|---|
| `/` y `/capacitaciones` | Público | Catálogo de cursos publicados vigentes, con búsqueda, filtros y paginación |
| `/login` | Público | Formulario de acceso |
| `/login?curso=<id>` | Público | Acceso que conserva un curso seleccionado y vuelve a su detalle |
| `/registro?curso=<id>` | Público | Alta participante; conserva el curso al alternar con login y al completar el registro |
| `/coordinador/*` | Administrador | Redirección heredada a `/admin/clases` |
| `/instructor` | Instructor | Redirige a sus clases |
| `/instructor/clases` | Instructor | Clases asignadas |
| `/instructor/clases/:id/qr` | Instructor | Proyección del QR rotativo |
| `/participante` | Agremiado | Redirige a sus clases |
| `/participante/clases` | Agremiado | Clases inscritas |
| `/participante/clases/:id/escanear` | Agremiado | Escáner de una clase |
| `/participante/escanear` | Agremiado | Escáner general |
| `/asistencia/marcar?token=...` | Agremiado | Registro desde enlace QR |
| `/admin` | Administrador | Accesos de gestión y salud de API, Postgres y Redis |
| `/admin/clases` | Administrador | Listado y cancelación |
| `/admin/clases/nueva` | Administrador | Crear clase |
| `/admin/clases/:id` | Administrador | Detalle e inscripciones |
| `/admin/clases/:id/editar` | Administrador | Editar clase |
| `/admin/clases/:id/asistencia` | Administrador | Presentes y ausentes |
| `/admin/clases/:id/qr` | Administrador | Proyección del QR rotativo |
| `/sin-permiso` | Público | Mensaje 403 |
| Ruta sin coincidencia en React Router | Público | Página 404 |

## HU-22 / SCRUM-67: entrada pública e inscripción

`/` y `/capacitaciones` muestran el catálogo público. «Inscribirme» abre
`/login?curso=<id>` sin sesión, o `/cursos/<id>` con sesión. El registro y los enlaces
de acceso del formulario/encabezado conservan la selección. Autenticarse nunca
registra una inscripción: la persona la confirma en el detalle.

Aquí `id` corresponde al curso: decimal positivo de 1–15 dígitos, sin cero inicial.
No es el identificador demo de clase `c-1` del mapa histórico. Una selección
inválida/duplicada se descarta y no acepta destinos externos. Un 401 en curso o
formularios de acceso conserva la selección válida; el QR conserva su retorno
interno con query por el guard existente.

El encabezado anónimo incluye «Consultar constancias» → `/verificar`; también
se conserva `/verificar/:codigo`. Ambas rutas son públicas; el PDF sigue protegido.
La portada conserva el enlace al sitio institucional, búsqueda, filtros y paginación.
Uso, pruebas y preparación del subdominio: [catálogo público](esp/catalogoPublico.md).

Una ruta protegida sin sesión lleva al login y conserva el destino, incluida la
query del QR. Un usuario de otro rol vuelve a su propio inicio. Si el token falta,
venció (`exp` del JWT) o el servidor lo rechaza, el login muestra «Tu sesión expiró». Estos controles
del navegador no sustituyen la autorización del backend.

## Entrar con el backend real

Sigue la instalación de Postgres, Redis y las variables de entorno en el
[README](../README.md#instalación-local-integrante-nuevo). En `frontend/.env` usa:

```dotenv
VITE_API_URL=/api
VITE_BACKEND_URL=http://localhost:8080
VITE_USE_MOCKS=false
```

Ejecuta `npm run dev` y abre <http://localhost:5173/login>. Usa el administrador
configurado mediante `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `backend/.env`, que el seed
crea si no existe. Fuera de producción también se cargan las
[cuentas de prueba de la semilla](../backend/src/seeds/usuariosSemilla.ts).
La administración gestiona las clases. El instructor ve las asignadas y el
agremiado registra su propia asistencia. La [API](API.md) valida cada operación.

Los puertos 4173, 4174 y 8180 se reservan para las [pruebas E2E](e2e.md); Playwright
levanta y detiene esas aplicaciones automáticamente.
