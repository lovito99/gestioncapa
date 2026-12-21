# Documentación del frontend

Guía de GestionCapa para quien recibe el frontend: cómo está organizado, cómo ejecutarlo
con datos simulados y con el backend real, qué rutas ve cada rol y cómo correr las pruebas
(Vitest y E2E con Playwright). Tarea SCRUM-342, parte de T-29.

Requisitos: **Node.js 24** y **npm 11**. Todos los comandos se ejecutan desde la raíz del
monorepo, salvo que se indique otra carpeta.

## 1. Tecnologías

| Área | Herramienta |
|---|---|
| Interfaz | React 19 + TypeScript 6 |
| Compilación | Vite 8 (`@vitejs/plugin-react`) |
| Estilos | Tailwind CSS 4 (`@tailwindcss/vite`), `clsx` y `tailwind-merge` |
| Rutas | React Router 7 (`createBrowserRouter`) |
| Datos del servidor | TanStack Query 5 + axios |
| Formularios | React Hook Form + Zod 4 |
| Íconos y avisos | lucide-react, sonner |
| Funciones específicas | `qrcode.react` y `qr-scanner` (asistencia), `date-fns` (fechas) |
| Datos simulados | MSW 3 (Mock Service Worker) |
| Pruebas | Vitest 5 + happy-dom, Playwright (E2E) |
| Revisión de código | oxlint |
| Servidor de producción | Express 5 (`server.js`, `servidor.js`) |

## 2. Estructura

```text
frontend/
  index.html            Documento de entrada de Vite
  server.js             Arranca Express para servir dist/ (puerto 3000 por defecto)
  servidor.js           Express: sirve dist/, reenvía /api al backend y agrega la
                        vista previa de /c/:id para WhatsApp
  vistaCurso.js         Genera esa vista previa
  test/                 Prueba del servidor Express (node --test)
  scripts/              Utilidades (portadas sociales)
  public/               Archivos estáticos: portadas y mockServiceWorker.js
  src/
    main.tsx            Punto de entrada: proveedores y arranque de MSW
    rutas.tsx           Todas las rutas de la aplicación
    index.css           Tailwind y variables de diseño
    auth/               Sesión (AuthContext), RutaProtegida, inicio por rol
    components/
      layout/           Encabezado, Navegacion, PiePagina, Pagina, Logo
      ui/               Botón, Campo, Entrada, Diálogo, Tabla, Pestañas, Alerta…
      legal/            Casillas y enlaces de términos y privacidad
    lib/                Cliente axios (api.ts), sesión/token, capacidades, formatos
    servicios/          Una unidad por área: llamadas a la API con hooks de TanStack Query
    mocks/              Backend simulado con MSW: handlers y datos de prueba
    paginas/            Pantallas, una carpeta por área (ver sección 4)
    types/              Contrato de datos con el backend (api.ts)
```

Convenciones del repositorio ([AGENTS.md](../AGENTS.md)): nombres de archivos y de
variables en español, `camelCase` para funciones y variables, `PascalCase` para
componentes y tipos, sin guiones bajos. El alias `@/` apunta a `frontend/src/`.

### Flujo de una pantalla

1. `rutas.tsx` asocia la URL con una página de `paginas/`; las pantallas pesadas se
   cargan bajo demanda con `lazy`.
2. La página usa hooks de `servicios/` (por ejemplo `useQuery`), que llaman a `lib/api.ts`.
3. [El cliente Axios](../frontend/src/lib/api.ts) añade el token disponible y normaliza los
   errores como `ApiError`. Un 401 fuera del acceso, salida y flujo de Google expira la sesión.
   La recuperación y la confirmación de correo evitan la redirección automática.
4. Con datos simulados, MSW intercepta la llamada en el navegador y responde desde `mocks/`;
   con el backend real, la llamada llega a la API.

Los modos comparten servicios. El [router](../frontend/src/rutas.tsx) y la
[navegación](../frontend/src/components/layout/Navegacion.tsx) adaptan el aula y el menú al modo activo.

## 3. Cómo ejecutarlo

### 3.1 Con datos simulados (sin backend)

```bash
npm install --include=dev --include=optional
npm run dev:demo
```

Abre <http://localhost:5173/login>. Usa `frontend/.env.demo` (`VITE_USE_MOCKS=true`), no toca
tu `.env` y no necesita backend, Postgres ni Redis. Los datos viven en memoria: al recargar
la página vuelven a su estado inicial. Si el puerto 5173 está ocupado, cierra el otro Vite o
usa `npm run dev:demo -- --port 5174`.

MSW se inicia en desarrollo con `VITE_USE_MOCKS=true`. Simula las capacidades de la
sección 3.3. El menú de administración reserva Convocatorias para el modo real.

Usuarios de la demo (contraseña `demo123` en todos):

| Rol | Correo | Pantalla de inicio |
|---|---|---|
| Administrador | `ana.torres@cpppregion-cusco.com` | `/inicio` |
| Administrador | `admin@gestioncapa.local` | `/inicio` |
| Instructor | `carlos.mendoza@cpppregion-cusco.com` | `/inicio` |
| Instructor | `lucia.paredes@cpppregion-cusco.com` | `/inicio` |
| Agremiado | `maria.quispe@demo.cpppregion-cusco.com` | `/inicio` |
| Agremiado | `luz.apaza@demo.cpppregion-cusco.com` | `/inicio` |

El curso `24001` tiene un aula grabada de demostración en `/cursos/24001/aula`, que solo
existe en modo desarrollo con mocks.

### 3.2 Con el backend real

1. Levanta Postgres y Redis y configura `backend/.env` (instalación completa en el
   [README](../README.md#instalación-local-integrante-nuevo)). Crea las tablas y los usuarios con
   `npm run migrate` y `npm run seed`.
2. En `frontend/.env` (parte de `frontend/.env.example`):

   ```dotenv
   VITE_API_URL=/api
   VITE_BACKEND_URL=http://localhost:8080
   VITE_USE_MOCKS=false
   ```

3. Ejecuta `npm run dev` (levanta backend y frontend a la vez) y abre
   <http://localhost:5173/login>.
4. Entra con el administrador definido por `ADMIN_EMAIL` y `ADMIN_PASSWORD` en
   `backend/.env`. Fuera de producción, la [semilla](../backend/src/seeds/usuariosSemilla.ts)
   incluye a Ana, Carlos, Lucía, María y Luz. Conserva las claves de cuentas preexistentes.

En desarrollo, Vite reenvía `/api` a `VITE_BACKEND_URL`, así que el navegador siempre usa el
mismo origen de la página y no hay problemas de CORS.

**Servir el build.** `npm run build -w frontend` genera `frontend/dist/`; luego
`npm run start -w frontend` lo sirve con Express en el puerto 3000 y reenvía `/api` al
backend. En producción (`NODE_ENV=production`) `VITE_BACKEND_URL` debe ser un origen HTTPS
sin ruta, porque Express no reenvía `/api` y lo hace el proxy público; Express solo lo usa
para la vista previa de los enlaces compartidos. Un cambio en `VITE_BACKEND_URL` exige
reiniciar Express; un cambio en `VITE_API_URL` o `VITE_USE_MOCKS` exige recompilar.

### 3.3 Variables de entorno

| Variable | Valor típico | Efecto |
|---|---|---|
| `VITE_API_URL` | `/api` | Prefijo de la API |
| `VITE_BACKEND_URL` | `http://localhost:8080` | Destino del proxy de Vite y Express |
| `VITE_USE_MOCKS` | `false` / `true` | `true` activa MSW en desarrollo |
| `PORT` | `3000` | Puerto de Express |

Con `VITE_USE_MOCKS=false`, [capacidades.ts](../frontend/src/lib/capacidades.ts) usa estos
valores si se omite la variable. Tener un control visible no garantiza que la API acepte la operación.

| Variable | Si se omite | Efecto en la interfaz |
|---|---|---|
| `VITE_DATOS_ACADEMICOS` | Activa | Datos académicos y lista de inscritos |
| `VITE_PLAZO_PAGO` | Activa | Plazo de pago |
| `VITE_CONSTANCIAS_DNI` | Activa | Consulta de constancias por DNI |
| `VITE_ASISTENCIA_SESION` | Activa | Asistencia por sesión, correcciones y descargas |
| `VITE_INVITADOS_SALA` | Activa | Enlace de invitado a la sala |
| `VITE_INSCRIPCION_TARDIA` | Activa | Inscripción tardía por administrador o instructor |
| `VITE_CIERRE_INSCRIPCIONES` | Activa | Fecha y aviso de cierre |
| `VITE_GRABACIONES` | Activa | Grabaciones por sesión |
| `VITE_QUITAR_MATERIAL` | Inactiva | Opción «Quitar» |
| `VITE_CONTRASENA_TEMPORAL` | Inactiva | Creación de cuentas con contraseña temporal |
| `VITE_REINTENTO_CORREO` | Inactiva | Opción «Reintentar» en correos con error |
| `VITE_SEDES` | Inactiva | Gestión de sedes |

Las primeras ocho se desactivan con `false`. Las últimas cuatro requieren `true` y
verificación del soporte del servidor. En [la plantilla](../frontend/.env.example),
`VITE_ASISTENCIA_SESION` figura dos veces (primero `true`, al final `false`) y
`VITE_INVITADOS_SALA` vale `false`. Revisa los valores efectivos del entorno.
Al desactivar la asistencia por sesión, la ruta de clase mantiene la vista anterior.

## 4. Rutas por rol

Los roles técnicos son `ADMIN`, `INSTRUCTOR` y `AGREMIADO` (el participante). Los tres
entran a `/inicio`, que muestra un panel distinto según el rol. Cada ruta se protege con
`RutaProtegida` (`src/auth/RutaProtegida.tsx`):

- Sin sesión, lleva a `/login` y conserva el destino original, incluida la query del QR.
- Con un rol que no corresponde, devuelve al inicio del usuario.
- Un token vencido (`exp` del JWT) o rechazado por el servidor lleva al login con
  «Tu sesión expiró».
- Los instructores y agremiados con consentimiento pendiente van a `/aceptar-condiciones`.
  Una cuenta que debe cambiar su clave va a `/contrasena-temporal`.

Estos controles solo ordenan la navegación. La autorización real la hace el backend.

### Rutas públicas

| Ruta | Pantalla |
|---|---|
| `/` | Portada con el catálogo de capacitaciones |
| `/capacitaciones`, `/capacitaciones/:id`, `/c/:id` | Catálogo y detalle públicos (`/c/:id` es el enlace corto para WhatsApp) |
| `/login`, `/login/google`, `/registro`, `/recuperar` | Acceso, registro y recuperación de contraseña |
| `/contrasena-temporal`, `/confirmar-correo` | Cambio de contraseña temporal y confirmación de correo |
| `/verificar`, `/verificar/:codigo` | Verificación de constancias y certificados |
| `/terminos`, `/privacidad`, `/terminos/:version`, `/consentimiento`, `/aceptar-condiciones` | Textos legales y consentimiento |
| `/sala/i/:codigo` | Invitado a una sala virtual (requiere `VITE_INVITADOS_SALA`) |
| `/sin-permiso` y cualquier otra | Mensaje 403 y página 404 |

### Rutas con sesión

El servidor limita los datos por rol, titularidad y asignación. Por ejemplo, el instructor
consulta sus cursos y el agremiado consulta sus propios registros.

| Ruta | Pantalla |
|---|---|
| `/inicio` | Panel del rol |
| `/perfil` | Datos de la cuenta |
| `/catalogo`, `/cursos`, `/cursos/:id` | Catálogo, lista y detalle de cursos |
| `/historial`, `/historial/:usuarioId` | Historial académico |
| `/reuniones`, `/reuniones/:identificador` | Reuniones virtuales y sala |
| `/certificados/:codigo` | Certificado |
| `/historial/asistencia/:id` | Asistencia del agremiado con `VITE_ASISTENCIA_SESION` activa |
| `/cursos/:id/inscritos` | Inscritos para administración e instructor autorizado con `VITE_DATOS_ACADEMICOS` activa |
| `/cursos/:id/grabaciones`, `/cursos/:id/grabaciones/:sesionId` | Lista y reproductor con `VITE_GRABACIONES` activa |

### Administrador (`/admin`)

| Ruta | Pantalla |
|---|---|
| `/admin` | Estado del sistema (API, Postgres y Redis) |
| `/admin/clases`, `/nueva`, `/:id`, `/:id/editar` | Gestión de clases |
| `/admin/clases/:id/asistencia`, `/:id/qr`, `/:id/puerta` | Asistencia, QR rotativo y asistencia en la puerta |
| `/admin/cursos/nuevo`, `/:id/editar` | Alta y edición de cursos |
| `/admin/cursos/:id/material`, `/lecciones`, `/contenido` | Material y contenido del curso |
| `/admin/cursos/:id/sesiones`, `/sesiones/nueva`, `/sesiones/:sesionId/editar` | Sesiones del curso |
| `/admin/cursos/:id/evaluaciones/configuracion` | Política de evaluación |
| `/admin/cursos/:id/convocatoria`, `/admin/convocatorias` | Convocatorias |
| `/admin/cursos/:id/cerrar`, `/certificados`, `/admin/certificados` | Cierre del curso y certificados |
| `/admin/pagos` | Bandeja y búsqueda de pendientes por DNI con [datos simulados](../frontend/src/mocks/pagos.ts). La API revisada carece de esos listados específicos. |
| `/admin/pagos/conciliar` | [Consulta por referencia](../frontend/src/paginas/pagos/EfectivoPagina.tsx), registro de efectivo, revisión de transferencia y conciliación con la pasarela. |
| `/admin/usuarios`, `/admin/reportes`, `/admin/historial` | Usuarios, reportes e historiales |
| `/admin/notificaciones/correo` | Correos enviados |
| `/admin/cursos/:id/inscripcion-tardia` | Inscripción tardía con `VITE_INSCRIPCION_TARDIA` activa |
| `/admin/sedes` | Vista condicionada a `VITE_SEDES`, sin ruta de sedes en la API revisada |

Para administradores, `/coordinador/*` redirige a `/admin/clases` por compatibilidad.

### Instructor (`/instructor`)

| Ruta | Pantalla |
|---|---|
| `/instructor/clases` | Clases asignadas |
| `/instructor/clases/:id/asistencia`, `/puerta` | Asistencia y asistencia en la puerta |
| `/instructor/clases/:id/qr` | Proyección del QR rotativo |
| `/instructor/cursos/:id/material`, `/lecciones`, `/contenido` | Material y contenido de sus cursos |
| `/instructor/cursos/:id/requisitos`, `/evaluaciones` | Requisitos y evaluaciones |
| `/instructor/cursos/:id/inscripcion-tardia` | Inscripción tardía (requiere `VITE_INSCRIPCION_TARDIA`) |

### Agremiado (participante)

| Ruta | Pantalla |
|---|---|
| `/participante/clases`, `/participante/clases/:id` | Clases inscritas y su detalle |
| `/participante/cursos` | Mis cursos |
| `/participante/certificados` | Mis certificados |
| `/participante/mi-qr` | QR personal para la puerta |
| `/participante/escanear`, `/participante/clases/:id/escanear` | Escáner de asistencia |
| `/asistencia/marcar?token=…` | Destino del QR al escanearlo con la cámara del celular |
| `/cursos/:id/pagar` | Pago del curso (en línea, transferencia o efectivo) |
| `/cursos/:id/aula` | Aula con API real. La subruta `lecciones/:materialId` abre una lección |
| `/cursos/:id/evaluaciones`, `/:evaluacionId` | Lista y rendición de evaluaciones |

El menú lateral de cada rol sale de `src/components/layout/Navegacion.tsx`; si agregas una
pantalla, añádela allí y en `rutas.tsx`. El mapa de acceso y el detalle de las rutas de
clases están en [rutas.md](rutas.md).

## 5. Pruebas

Hay dos niveles: Vitest (unidad y componentes) y Playwright (extremo a extremo).

### 5.1 Vitest

```bash
npm run test -w frontend           # Vitest + prueba del servidor Express
cd frontend && npx vitest run      # solo Vitest
npx vitest run src/lib             # una carpeta o un archivo
```

Las pruebas viven junto al código que
verifican (`*.test.ts` y `*.test.tsx`). La configuración (`frontend/vitest.config.ts`) usa el
alias `@/` y fija `VITE_API_URL=http://localhost/api`, porque en Node una ruta relativa no
existe. Las pruebas de componentes usan happy-dom y los handlers de MSW de `src/mocks/`.

`npm run test:servidor -w frontend` ejecuta `frontend/test/servidor.prueba.js` con el ejecutor de Node:
comprueba el proxy de `/api` y que las rutas de React devuelvan `index.html`.

Para revisar tipos y código sin compilar: `npm run typecheck -w frontend` y
`npm run lint -w frontend`.

### 5.2 E2E con Playwright

Las pruebas manejan un navegador (Chromium) y viven en `e2e/`. Hay dos perfiles; la guía
completa es [e2e.md](e2e.md).

| Perfil | Qué prueba | Puerto | Comando |
|---|---|---|---|
| **Demo** | Interfaz con datos simulados (MSW), en escritorio y móvil (Pixel 7) | 4173 | `npm run e2e` |
| **Real** | Frontend, API, Postgres y Redis reales (base `gestioncapa_e2e`) | 4174 y 8180 | `npm run e2e:real` |

Primera vez: `npm run e2e:inst` instala Chromium. Playwright levanta y detiene los
servidores solo; no abras antes los puertos 4173, 4174 ni 8180.

| Comando | Uso |
|---|---|
| `npm run e2e -- --project=escritorio` | Solo escritorio |
| `npm run e2e -- --grep CLA-03` | Solo una prueba por su ID |
| `npm run e2e -- e2e/prb/demo/entrada.spec.ts` | Solo un archivo |
| `npm run e2e:ui` / `npm run e2e:ver` | Interfaz visual de Playwright / navegador visible |
| `npm run e2e:inf` / `npm run e2e:inf:real` | Abrir el informe HTML |
| `npm run e2e:tipos` | Revisar tipos de las pruebas |

El perfil real requiere PostgreSQL y Redis de prueba. Configura `DB_HOST`, `DB_PORT`,
`DB_USER`, `DB_PASSWORD` y `REDIS_URL` para el backend. El [preparador](../backend/src/scripts/e2e.ts)
reinicia las clases en `gestioncapa_e2e`.

Estructura: `e2e/prb/demo` y `e2e/prb/real`, con ayudas en `e2e/ayud`.
Cada prueba lleva en el título el ID del criterio que cubre (por ejemplo `CLA-03`), definido en
`docs/esp/`. Los selectores usan textos visibles, etiquetas y roles accesibles, no clases CSS.

### 5.3 Integración continua

Las GitHub Actions de `.github/workflows/` ejecutan en cada pull request:

- `calidad.yml`: clave Jira en la rama o el título, auditoría de dependencias, `typecheck`,
  `build`, `npm test` y las pruebas de integración del backend.
- `e2e.yml`: instala Chromium y corre los perfiles demo y real; sube informes y trazas como
  artefactos.

Antes de enviar cambios, corre en local `npm run typecheck`, `npm test` y `npm run e2e`
(si tocaste algo del backend, también `npm run e2e:real`).

## 6. Agregar una pantalla o un endpoint

1. Si hay un endpoint nuevo, actualiza los tipos en `src/types/api.ts` y agrega su hook en
   `src/servicios/`.
2. Agrega su respuesta simulada en `src/mocks/` y regístrala en `handlers.ts`.
3. Crea la página en `src/paginas/<area>/` y registra su ruta en `src/rutas.tsx`.
4. Si debe aparecer en el menú, añádela en `Navegacion.tsx`.
5. Escribe una prueba Vitest junto al código y, si es un flujo de usuario, una prueba E2E
   con su ID de criterio.
6. Contrato con el backend: [API.md](API.md).

## 7. Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `npm run dev:demo` falla porque 5173 está ocupado | Cierra el otro Vite o usa `-- --port 5174` |
| Entras al login real con `demo123` y falla | Comprueba el entorno y la semilla. Para el administrador inicial usa `ADMIN_EMAIL` y `ADMIN_PASSWORD` |
| Una pantalla del Figma no aparece con el backend real | Comprueba el rol, el modo, la sección 3.3 y el soporte real en la API |
| Error 422 al enviar un formulario | El backend rechaza campos que no conoce; revisa `src/types/api.ts` frente a su esquema |
| Playwright indica puerto en uso | Cierra lo que use 4173, 4174 u 8180: no reutiliza servidores |
| `npm run start -w frontend` dice que no existe `dist` | Ejecuta antes `npm run build -w frontend` |
| Datos de la demo desaparecen | Es lo esperado: viven en memoria y se reinician al recargar |
