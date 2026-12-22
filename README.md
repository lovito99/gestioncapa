# GestionCapa

Subdominio de gestión de capacitaciones del Colegio Profesional de Profesores del Perú – Región Cusco (CPPP), en desarrollo/test. Backend TypeScript en Node 24, frontend Vite/React en TypeScript, autenticacion JWT, Postgres y Redis levantados con Docker Compose.

**Docker de producción** · [Requisitos, imágenes de GHCR, instalación y recuperación](docs/produccion.md)

**VPS de Cusco** · [Manual de Docker con dominios y comandos](docs/manualDocker.md) · [PDF](output/pdf/manualDocker.pdf) · [Mapa interactivo](.archify/architecture-docker-20261222-080308/docker.html)

**T-29 · Documentación del proyecto** · [Guías por área y revisión del Scrum Master](docs/proyecto.md) · [Versión PDF](docs/proyecto.pdf)

Versionado: [convención Git de cinco niveles](VERSIONING.md). El agente recomienda
versiones y comandos; las operaciones Git las ejecuta el usuario manualmente.

[T-23: cambio de enfoque, sprints y compatibilidad](docs/esp/reestructuracionCppp.md).
[Requisitos CPPP, brechas y etapas de implementación](docs/enfoqueCppp.md).
La portada `/` ofrece el catálogo sin sesión; los datos demo no son registros oficiales.

## Entrar rápidamente y ejecutar E2E

Desde la raíz, `npm run dev:demo` abre la aplicación con datos demo en
`http://localhost:5173/login`, sin requerir Postgres ni Redis. Si aún no instalaste
las dependencias, ejecuta `npm install --include=dev --include=optional` primero.
Cuenta de administrador de demostración: `ana.torres@cpppregion-cusco.com` / `demo123`.

- [Rutas, cuentas y acceso demo o real](docs/rutas.md).
- [Playwright, carpetas y comandos E2E](docs/e2e.md).
- Especificaciones: [entrada](docs/esp/entrada.md), [clases](docs/esp/clases.md),
  [asistencia](docs/esp/asist.md), [calidad y entorno](docs/esp/calidad.md),
  [acceso por rol y sesión](docs/esp/roles.md), [autorización en el servidor](docs/esp/permisos.md),
  [programar clase](docs/esp/programar.md), [evitar solapamiento](docs/esp/solapamiento.md),
  [inscribir participante](docs/esp/inscripcion.md), [base de datos](docs/esp/base-datos.md)
  [QR rotativo](docs/esp/qr.md) y [registrar y consultar asistencia](docs/esp/asistencia.md).
- [Calidad antes de integrar](docs/calidad.md).
- [HU-13: cursos, módulos, catálogo y materiales](docs/esp/cursos.md).
- [HU-14: búsqueda, filtros y cupos del catálogo](docs/esp/catalogo.md).
- [HU-16: inscripción gratuita y reserva pendiente de pago](docs/esp/inscripcionCurso.md).
- [HU-33 · Verificación del padrón y revisión administrativa](docs/esp/inscripcionCurso.md#hu-33--verificación-del-padrón).
  Sin un padrón vigente, las nuevas solicitudes con DNI quedan pendientes de verificación.
- [HU-18: historial, asistencia y descarga de certificados](docs/esp/historial.md).
- [HU-20: emisión y verificación de constancias con QR, demo Sprint 2](docs/esp/certificados.md).
- [HU-50: registro con DNI, sesión y auditoría](docs/esp/registro.md).
- [HU-10: asistencia móvil y medición pendiente SCRUM-96](docs/esp/experiencia-movil.md).
- [Ajustes y evidencia según el documento del proceso de desarrollo](docs/esp/ajustes.md).

```bash
npm run e2e:inst
npm run e2e
npm run e2e:real # requiere Postgres y Redis; usa gestioncapa_e2e
```

## Cursos demo

El modo demo incluye cuatro cursos con módulos, PDF descargable, enlaces y video de
prueba. Con el backend real, se cargan con `npm run migrate` y `npm run seed`.
Administrador e instructor los ven en **Mis cursos**; los colegiados ven los
publicados en **Catálogo de cursos**. Uno queda en borrador para probar la
publicación y otro está sin cupos para comprobar el bloqueo. [Cursos, cuentas y materiales demo](docs/esp/cursos.md#cursos-demo-precargados).

## Reuniones virtuales

Integración Jitsi y sala personalizada en `/reuniones`. Preparación, rutas y alcance en [docs/reuniones.md](docs/reuniones.md).

## Requisitos

- Node.js 24.x
- npm 11.x
- Docker activo con Compose v2 (`docker compose version`)

## Estructura

```text
backend/
  server.js
  src/
    config/
    routes/
    controllers/
    dto/
    services/
    repositories/
    entities/
    providers/
    plugins/
    shared/
frontend/
  server.js
  public/
  src/
    auth/
    components/
    lib/
    mocks/
    paginas/
    servicios/
    types/
e2e/
  ayud/
  prb/
    demo/
    real/
docs/
  esp/
```

## Git y archivos ignorados

El proyecto tiene `.gitignore` en la raiz, en `backend/` y en `frontend/`.

No se suben al repositorio:

```text
node_modules/
dist/
.env
*.log
coverage/
.vite/
```

`node_modules/` puede aparecer en la raiz porque este proyecto usa npm workspaces. Es normal: npm instala dependencias compartidas arriba para `backend` y `frontend`.

`package-lock.json` se genera localmente para resolver y auditar las dependencias. El repositorio versiona los rangos de los manifiestos.

Los archivos `.env.example` si se suben porque son plantillas sin secretos reales. Los `.env` locales no se suben.

## Instalación local (integrante nuevo)

Requiere Node 24, npm 11 y Docker con Compose. Desde la raíz del repositorio:

```bash
git clone https://github.com/lovito99/gestioncapa.git
cd gestioncapa
npm install --include=dev --include=optional
npm run env:init                # crea backend/.env con secretos aleatorios
docker compose --env-file backend/.env up -d --wait
cp frontend/.env.example frontend/.env
npm run bd:migrate
npm run bd:seed                    # usuarios de todos los roles + clases, inscripciones y asistencia demo
npm run dev
```

- Frontend: `http://localhost:5173` · Backend: `http://localhost:8080` · Salud: `http://localhost:8080/api/health`
- El menú muestra las opciones de cada rol. El inicio común es `/inicio`. El administrador
  consulta el estado en `/admin` y gestiona las clases, inscripciones y asistencia
  desde **Clases**. Instructor y participante conservan sus pantallas personales.
- Consulta `ADMIN_PASSWORD` en `backend/.env`. `npm run env:init` conserva los archivos existentes.
- `frontend/.env.example` trae `VITE_USE_MOCKS=false`. Revisa las [capacidades del frontend](docs/frontend.md#33-variables-de-entorno) antes de comparar la demo con la API real.

Usuarios que crea `npm run bd:seed` (fuera de producción):

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `ADMIN_EMAIL` de `backend/.env` | `ADMIN_PASSWORD` de `backend/.env` |
| Administradora demo | `ana.torres@cpppregion-cusco.com` | `demo123` |
| Instructor | `carlos.mendoza@cpppregion-cusco.com` | `demo123` |
| Instructora | `lucia.paredes@cpppregion-cusco.com` | `demo123` |
| Agremiado | `maria.quispe@demo.cpppregion-cusco.com` | `demo123` |
| Agremiado | `luz.apaza@demo.cpppregion-cusco.com` | `demo123` |

Con `NODE_ENV=production` el seed solo crea el administrador. El seed es idempotente:
no duplica usuarios ni cambia la clave de los que ya existen.

Fuera de producción también carga cinco clases con el prefijo `Demo ·`, asignadas
a Carlos y Lucía, nueve inscripciones de María y Luz y una asistencia de ejemplo.
Así, los administradores tienen datos en sus tablas, ambos instructores
ven clases asignadas y ambos participantes ven sus inscripciones. Incluye una
clase cancelada y una clase pasada con un presente y un ausente.
Las fechas se calculan desde el día de la primera ejecución en Lima; repetir el
seed conserva las fechas, estados, contraseñas y asistencias existentes. Si una
clase nueva se cruza con un horario existente, el seed falla sin guardar cambios.

### Base de datos y migraciones

Cada cambio del esquema es un archivo versionado en `backend/migraciones/`
(`0001_usuarios.sql`, `0002_organizaciones.sql`…). Detalle en
[docs/esp/base-datos.md](docs/esp/base-datos.md).

```bash
npm run bd:migrate                          # aplica las pendientes, en orden
npm run migrate:estado                   # aplicadas y pendientes
npm run migrate:nueva -- agregar campo   # crea backend/migraciones/NNNN-agregarCampo.sql
```

- Después de `git pull`, ejecuta `npm run bd:migrate`: el servidor y el seed no arrancan
  si hay migraciones pendientes y te dicen cuáles.
- **Nunca edites una migración ya aplicada** (`migrate` lo detecta por checksum). Para
  cambiar algo, crea una migración nueva.
- Si dos ramas crean el mismo número, `migrate` lo detecta: renumera la tuya.
- Las tablas antiguas `clases` e `inscripciones` se convierten solas a `classes` y
  `enrollments`, conservando los datos.

Para disponer de reuniones demo iniciadas, ejecuta `npm run bd:seed:reuniones`
(desde la raíz o `backend/`). Asegura los datos de prueba, inicia solo las salas
demo programadas de clases activas y muestra sus enlaces. Conserva las canceladas,
finalizadas y los accesos revocados; no se admite en producción. La conexión
audiovisual requiere [Jitsi configurado y activo](docs/reuniones.md#preparación).

### Variables de entorno

El backend valida `backend/.env` **antes** de abrir el puerto. Si falta una
variable requerida o conserva un marcador `CAMBIA_...` de `.env.example`, termina
con un mensaje como este:

```text
Configuración inválida: el servidor no arrancará hasta corregir estas variables de backend/.env:
  - JWT_SECRET: tiene el valor de ejemplo; reemplázalo por uno propio
  - ADMIN_PASSWORD: falta
Copia los nombres de backend/.env.example o genera un .env local con: npm run env:init
```

Requeridas: `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `REDIS_URL`,
`JWT_SECRET` y `QR_SECRET` (32+ caracteres cada uno), `ADMIN_EMAIL` y `ADMIN_PASSWORD`
(12+ caracteres). Si ya tenías un `backend/.env` antiguo, agrega `QR_SECRET` y reemplaza
`JWT_SECRET` y `ADMIN_PASSWORD`
(por ejemplo con `openssl rand -base64 32`) o bórralo y ejecuta `npm run env:init`.

Compose carga las credenciales generadas desde `backend/.env` y publica los
servicios en la interfaz local. Si necesitas otros puertos, configura
`POSTGRES_PORT` y `REDIS_PORT` en ese archivo y sincroniza
`DB_PORT` y el puerto de `REDIS_URL`.

### Servicios Docker

```bash
docker compose --env-file backend/.env ps
docker compose --env-file backend/.env stop
docker compose --env-file backend/.env up -d --wait
docker exec -it gestioncapa-postgres psql -U gestiondecapacitacion -d gestiondecapacitacion
docker exec -it gestioncapa-redis redis-cli ping
```

Para una instalación existente que utilizó la contraseña anterior, sigue la
[rotación de credenciales locales](docs/esp/sprints/seguridad/t-08/despliegue.md#rotación-local).
Para publicar, consulta la misma guía y verifica primero el proxy HTTPS.

Si `npm run bd:migrate` falla con `ECONNREFUSED 127.0.0.1:5432` aunque los
contenedores aparezcan como `Up`, comprueba los puertos publicados y sus redes:

```bash
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker inspect gestioncapa-postgres gestioncapa-redis --format '{{.Name}} puertos={{json .NetworkSettings.Ports}} redes={{json .NetworkSettings.Networks}}'
```

Con los puertos por defecto deben aparecer `5432->5432/tcp` para PostgreSQL y
`6379->6379/tcp` para Redis. Si los contenedores creados con `docker run` muestran
`puertos={}` y `redes={}`, quedaron desconectados de la red de Docker. Para cada
contenedor que muestre ese estado, recupera su conexión a `bridge`:

```bash
docker network connect bridge gestioncapa-postgres
docker network connect bridge gestioncapa-redis
```

Esto conserva los contenedores y sus volúmenes, y reactiva los puertos configurados
al crearlos. Confirma que los puertos aparecen en `docker ps` y vuelve a ejecutar,
desde la raíz del repositorio:

```bash
npm run bd:migrate
npm run migrate:estado
```

### Calidad antes de un Pull Request

```bash
npm run verificar          # typecheck + build + pruebas unitarias
NODE_ENV=test npm run test:integracion   # usar PostgreSQL y Redis de pruebas
```

GitHub Actions repite ambos en cada Pull Request, y la integración a `main` requiere
la aprobación de otro integrante. Detalles en [docs/calidad.md](docs/calidad.md).

## Flujo de la aplicación

1. El usuario entra al login.
2. El backend valida correo y clave contra Postgres.
3. Si las credenciales son correctas, se emite un JWT.
4. El frontend guarda la sesión y muestra el panel correspondiente al rol.
   - El administrador gestiona cursos, clases, inscritos y asistencia, y consulta el estado del sistema.
   - El instructor consulta sus clases y muestra el QR de asistencia.
   - El agremiado consulta sus clases y escanea el QR para registrar asistencia.

### Acceso con Google (HU-41)

`googleHabilitado` está apagado por defecto. Para habilitarlo, configura
`googleClienteId` y `googleClienteSecreto` solo en backend, aplica la
migración `0048-identidadGoogle.sql` y registra en Google Cloud la URI
exacta `<FRONTEND_URL>/api/auth/google/callback`. El navegador usa
`/api` en su mismo origen. Producción requiere HTTPS. El primer acceso
con correo externo necesita el transporte SMTP de GestionCapa.

Excluye la consulta del callback en los registros de proxies y
observabilidad. En Nginx, una opción es una ubicación exacta
`location = /api/auth/google/callback` con `access_log off;` y el
mismo reenvío, host y cabeceras de `location /`. Aplica el filtro en
todas las entradas que puedan ver el callback.

Si Fastify recibe tráfico desde un proxy local, configura
`googleProxyConfiable` con su IP solo cuando el borde sobrescriba
`X-Real-IP` y los puertos de los procesos queden accesibles únicamente
desde proxies autorizados. Si queda vacío, Fastify obtiene la IP desde el proxy de producción configurado
en T-08 o desde la conexión local en desarrollo. [Plan de publicación](docs/esp/sprints/acceso/hu-41/plan.md)

### Datos simulados (MSW)

Sin backend, `npm run dev:demo` usa datos simulados con MSW (`VITE_USE_MOCKS=true` en `frontend/.env.demo`). Usuarios de prueba en ese modo:

| Rol | Correo | Contrasena |
|---|---|---|
| Administradora demo | `ana.torres@cpppregion-cusco.com` | `demo123` |
| Instructor | `carlos.mendoza@cpppregion-cusco.com` | `demo123` |
| Agremiado (inscrita en 2 clases) | `maria.quispe@demo.cpppregion-cusco.com` | `demo123` |
| Agremiado (inscrita en 1 clase) | `luz.apaza@demo.cpppregion-cusco.com` | `demo123` |
| Administrador | `admin@gestioncapa.local` | `demo123` |

Prueba del flujo de asistencia (Sprint 1) en un mismo computador:

1. En una ventana normal entra como **instructor**, abre «Primeros auxilios básicos», pulsa **Mostrar QR** y luego **Copiar enlace del QR (solo desarrollo)**.
2. En una ventana de incógnito entra como **Luz** y pega el enlace en la barra de direcciones antes de que venza (30 s): aparece «¡Asistencia registrada!». Con una webcam también puedes usar **Registrar asistencia** y apuntar al QR.
3. En **la misma ventana de incógnito** cierra sesión, entra como **administradora** y abre la asistencia de la clase: Luz aparece como Presente con hora de Lima.

Los datos simulados viven en la memoria de cada ventana, por eso el paso 3 se hace en la ventana de Luz. La cámara del navegador solo funciona con `https` o en `localhost`; para probar desde un celular real hace falta `https` y el backend real.

Pruebas automáticas del flujo de asistencia (sobre la API simulada):

```bash
npm test -w frontend
```

Para usar el backend real, poner `VITE_USE_MOCKS=false` y `VITE_API_URL=/api`. En desarrollo, Vite y el servidor Express del frontend redirigen `/api` a `VITE_BACKEND_URL` (por defecto `http://localhost:8080`). El contrato de datos que espera el frontend esta en `frontend/src/types/api.ts`.

## Scripts principales

```bash
npm run dev
npm run env:init
npm run bd:migrate
npm run migrate:estado
npm run migrate:nueva -- descripcion
npm run bd:seed
npm run typecheck
npm run build
npm test
npm run verificar
NODE_ENV=test npm run test:integracion
npm run start
```

El backend arranca con `npm start` desde `backend/` o desde la raíz. En
desarrollo/test usa el código TypeScript actual cuando están presentes las
fuentes y las dependencias de desarrollo. Para detenerlo en la terminal, pulsa `Ctrl+C`.

En producción, compila manualmente desde la raíz antes de iniciar:

```bash
npm run build -w backend
npm run start -w backend
```

En desarrollo/test, `npm start` también levanta Jitsi local
cuando está habilitado en `backend/.env` y `jitsiDireccion` apunta a localhost.
Usa las imágenes ya descargadas y espera a que Jitsi esté disponible antes de
abrir la API. Requiere Docker activo y la [preparación de reuniones](docs/reuniones.md#preparación).
Las reuniones demo listas para entrar se preparan con `npm run bd:seed:reuniones`.

Frontend build/start:

```bash
npm run build -w frontend
npm run start -w frontend
```

El servidor del frontend carga `frontend/.env` y sirve el build existente en el puerto
3000. En desarrollo reenvía `/api` al backend. En producción el [proxy HTTPS](docs/esp/sprints/seguridad/t-08/despliegue.md) debe enviar `/api/` directamente a Fastify. El backend debe estar iniciado en otra terminal.
Si cambias solamente `VITE_BACKEND_URL` o el código del servidor Express, basta con
reiniciar `npm run start -w frontend`; no hace falta recompilar los archivos de React.
Las variables `VITE_API_URL` y `VITE_USE_MOCKS` se incorporan al build de React y sus
cambios requieren una compilación manual.

## Instalacion directa en Ubuntu 24.x

Instalar paquetes base:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt-get install -y build-essential git nginx
```

Instalar Node 24:

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v
npm -v
```

Instalar Docker:

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker ${USER}
newgrp docker
```

Crear Postgres con contrasena de desarrollo/test:

```bash
docker volume create gestioncapa_postgres_data
docker run --name gestioncapa-postgres -e TZ="America/Lima" -e POSTGRES_DB=gestiondecapacitacion -e POSTGRES_USER=gestiondecapacitacion -e POSTGRES_PASSWORD=gestiondecapacitacion -p 5432:5432 -d --restart=always -v gestioncapa_postgres_data:/var/lib/postgresql/data postgres:17
```

Crear Redis con contrasena de desarrollo/test:

```bash
docker volume create gestioncapa_redis_data
docker run --name gestioncapa-redis -e TZ="America/Lima" -p 6379:6379 -d --restart=always -v gestioncapa_redis_data:/data redis:8 redis-server --appendonly yes --requirepass "gestiondecapacitacion"
```

Validar:

```bash
docker ps
docker exec -it gestioncapa-postgres psql -U gestiondecapacitacion -d gestiondecapacitacion -c "select 1;"
docker exec -it gestioncapa-redis redis-cli -a gestiondecapacitacion ping
```

Clonar y preparar la aplicacion:

```bash
git clone https://github.com/lovito99/gestioncapa.git
cd gestioncapa
npm install
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
nano backend/.env
nano frontend/.env
npm run bd:migrate
npm run bd:seed
npm run build
```

Levantar con PM2:

```bash
sudo npm install -g pm2
pm2 start backend/server.js --name gestioncapa-backend
pm2 start frontend/server.js --name gestioncapa-frontend
pm2 startup ubuntu
pm2 save
```

Para producción con `NODE_ENV=production`, usa la [configuración HTTPS de T-08](docs/esp/sprints/seguridad/t-08/despliegue.md). Los ejemplos separados de abajo por sí solos no enrutan `/api/` desde el dominio del frontend.

Nginx backend:

```nginx
server {
  server_name api.tudominio.com;

  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_cache_bypass $http_upgrade;
  }
}
```

Nginx frontend:

```nginx
server {
  server_name app.tudominio.com;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_cache_bypass $http_upgrade;
  }
}
```

SSL:

```bash
sudo snap install --classic certbot
sudo certbot --nginx
```

## Arquitectura

Consulta los [flujos interactivos de arquitectura, acceso, cursos, inscripción,
pagos, asistencia, reuniones y constancias](docs/flujos.md), generados con Archify
a partir del código y con referencias a sus archivos.

### Backend

Lenguaje:

- TypeScript

Runtime y herramientas:

- Node.js 24.x
- npm workspaces
- tsx para desarrollo
- TypeScript compiler para build
- Scripts `npm run bd:migrate` y `npm run bd:seed` para preparar la base
- PM2 para ejecutar en servidor

Frameworks y librerias usadas:

- Fastify para API HTTP
- @fastify/cors para CORS
- @fastify/helmet para cabeceras de seguridad
- @fastify/sensible para errores HTTP
- @fastify/jwt para autenticacion JWT
- Zod para validar variables de entorno y datos
- pg para conexion con Postgres
- ioredis para conexion con Redis
- bcryptjs para hash de contrasenas
- dotenv para cargar `.env`

Estructura:

- `backend/src/config`: configuracion y variables de entorno
- `backend/src/controllers`, `dto`, `services`, `repositories`, `entities` y
  `providers`: capas globales con una carpeta por componente; `backend/src/routes`
  las compone (ver [arquitectura del backend](docs/arquitecturaBackend.md))
- `backend/src/seeds` y `backend/src/jobs`: datos de demostración y procesos periodicos
- `backend/src/plugins`: plugins de Fastify
- `backend/src/shared`: conexiones compartidas como Postgres y Redis, errores de aplicacion y transacciones

### Frontend

Lenguaje:

- TypeScript con TSX

Runtime y herramientas:

- Node.js 24.x
- Vite
- oxlint para revisar el codigo
- MSW para simular la API en desarrollo
- Express para servir el build en produccion

Frameworks y librerias usadas:

- React 19 y React Router
- TanStack Query para consultas al backend
- Axios para comunicacion con backend
- react-hook-form y Zod para formularios
- Tailwind CSS 4
- qrcode.react para dibujar el QR y qr-scanner para leerlo con la camara
- Vitest para pruebas automaticas
- lucide-react, sonner, date-fns

Consulta las [pantallas y rutas por rol](docs/frontend.md#4-rutas-por-rol).

### Base de datos y cache

Base de datos:

- PostgreSQL 17
- Base: `gestiondecapacitacion`
- Usuario: `gestiondecapacitacion`
- Contrasena desarrollo/test: `gestiondecapacitacion`
- Zona horaria: `America/Lima`

Cache:

- Redis 8
- Contrasena desarrollo/test: `gestiondecapacitacion`
- Persistencia con `appendonly yes`
- Zona horaria: `America/Lima`

Infraestructura local/test:

- Docker Compose (`docker-compose.yml`)
- Volumen Postgres: `gestioncapa_postgres_data`
- Volumen Redis: `gestioncapa_redis_data`

En produccion se deben cambiar las credenciales de Postgres, Redis, JWT y administrador por valores privados y fuertes.

HU-35: [roles, migración al CPPP y gestión de usuarios](docs/esp/rolesCppp.md).
