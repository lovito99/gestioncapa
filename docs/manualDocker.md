# GestionCapa en producción

**Manual de Docker · 22 de diciembre de 2026 · VPS de Cusco**

El VPS atiende tres subdominios con una IPv4 pública y nueve contenedores en ejecución. Nginx distribuye las peticiones HTTPS. El puente de Jitsi recibe el audio y el vídeo directamente por UDP.

[Mapa interactivo para descargar y abrir en el navegador](../.archify/architecture-docker-20261222-080308/docker.html) · [Versión para imprimir](../output/pdf/manualDocker.pdf) · [Guía general de recuperación](produccion.md)

![Nginx dirige las peticiones al frontend, la API y Jitsi. El navegador también se conecta al puente de vídeo.](graficos/rutasDocker.svg)

## 1. Dominios y rutas

Los tres registros **A** apuntan a **170.187.145.223**. El sitio principal `cpppregion-cusco.com` queda fuera del despliegue. No hace falta reservar otro dominio para cada contenedor.

| Dirección pública | Destino en Docker | Uso |
| --- | --- | --- |
| [app.cpppregion-cusco.com](https://app.cpppregion-cusco.com/login) | `frontend:3000` | Portal e inicio de sesión |
| `app.cpppregion-cusco.com/api/` | `backend:8080` | Sesión y retorno de Google |
| [api.cpppregion-cusco.com/api/health](https://api.cpppregion-cusco.com/api/health) | `backend:8080` | Salud de la API y los datos |
| [meet.cpppregion-cusco.com](https://meet.cpppregion-cusco.com/config.js) | `web:8000` | Recursos y señalización de Jitsi |

> **Si el servidor ya funciona**, empieza en la sección 8. Las secciones 4 a 7 documentan la instalación inicial. Copia únicamente los bloques de comandos, sin el indicador de la terminal ni las respuestas.

## 2. Las imágenes y los servicios

Una imagen contiene el software. Compose usa esa imagen para crear uno o más contenedores. [El archivo de producción](../compose.production.yml) define **10 servicios con 9 imágenes**. Ocho reportaron `healthy`, Nginx figuró como `Up` y la tarea `migrar` terminó con `Exited (0)`.

### Imágenes propias

Ambas imágenes se publicaron en GitHub Container Registry (GHCR) con la misma etiqueta. Sustituye `<SHA>` por la revisión completa que aparece debajo de la tabla.

| Servicio | Imagen | Función |
| --- | --- | --- |
| `frontend` | `ghcr.io/lovito99/gestioncapa-frontend:<SHA>` | Express sirve React y las vistas previas. |
| `backend` | `ghcr.io/lovito99/gestioncapa-backend:<SHA>` | Fastify atiende la API. |
| `migrar` | Misma imagen de `backend` | Aplica las migraciones y sale. |

```text
5653e42b50524b5b3ab753a074ea83cd1596bb24
```

### Siete imágenes externas

| Servicio | Imagen | Función |
| --- | --- | --- |
| `nginx` | `nginx:stable-alpine` | Termina TLS y enruta los tres dominios. |
| `postgres` | `postgres:17` | Base de datos de GestionCapa. |
| `redis` | `redis:8` | Almacén en memoria con persistencia AOF. |
| `web` | `ghcr.io/jitsi/web:stable-11248-2` | Sirve la biblioteca web y canaliza la señalización. |
| `prosody` | `ghcr.io/jitsi/prosody:stable-11248-2` | Valida el JWT y gestiona la mensajería XMPP. |
| `jicofo` | `ghcr.io/jitsi/jicofo:stable-11248-2` | Coordina la sala y comprueba el puente. |
| `jvb` | `ghcr.io/jitsi/jvb:stable-11248-2` | Distribuye audio, vídeo y pantalla. |

### Por qué Jitsi tiene cuatro imágenes

El portal carga `lib-jitsi-meet` desde `meet` y conecta la sala por `/http-bind`. Prosody consulta el acceso en `/api/jitsi/events/acceso` a través de Nginx. Jicofo coordina la conferencia y JVB transporta los medios. La aplicación desactiva el modo entre pares.

Los cuatro procesos comparten un dominio. Mantenerlos separados permite comprobar sus fallos por separado. Si la sala abre pero nadie escucha, revisa primero JVB y UDP 10000. Una respuesta correcta de `config.js` solo demuestra que funciona la parte web.

`node:24-bookworm-slim` sirve de base a ambas aplicaciones y ejecuta el preparador. `hello-world` solo probó Docker. Ninguna añade un servicio permanente.

## 3. Del código al VPS

![Publicación de las imágenes del frontend y backend y descarga en el VPS](graficos/publicacionDocker.svg)

### Equipo de desarrollo y GitHub

1. El responsable ejecuta manualmente `npm run build` en su equipo. Los cambios locales llegan al servidor únicamente después de publicarlos y desplegarlos.
2. Con la revisión en `main`, abre **GitHub Actions → Imágenes de producción → Run workflow** y selecciona `main`. El [flujo de publicación](../.github/workflows/imagenes.yml) instala las dependencias, ejecuta la auditoría, comprueba tipos y corre las pruebas.
3. GitHub construye las imágenes con los [Dockerfile del backend](../backend/Dockerfile) y [del frontend](../frontend/Dockerfile). Después de la prueba aislada, publica ambas en GHCR y guarda `produccion.tar.gz` como artefacto.
4. El VPS descarga las imágenes. Usa el SHA de la publicación correcta para `revision`. Un cambio de documentación puede avanzar `main` sin generar imágenes.

### Redes privadas y almacenamiento

| Red de Compose | Servicios conectados | Función |
| --- | --- | --- |
| `portal` | nginx, frontend, backend | Tráfico de la aplicación. El proxy de confianza ocupa la dirección .2. |
| `datos` | postgres, redis, migrar, backend | Red interna para PostgreSQL 5432 y Redis 6379. |
| `reuniones` | nginx, web, prosody, jicofo, jvb | Señalización, control y eventos de las salas. |

Con `redPortal=172.29.232`, el proxy usa `172.29.232.2` dentro de Docker. El navegador usa la IPv4 pública. El alias interno de `api` lleva las consultas de Prosody a Nginx.

| Volumen persistente | Ruta dentro del contenedor |
| --- | --- |
| `gestioncapa-produccion_postgres` | `/var/lib/postgresql/data` |
| `gestioncapa-produccion_redis` | `/data` |
| `gestioncapa-produccion_prosody` | `/var/lib/prosody` |

> **Conserva los tres volúmenes**, el archivo `.env.production` y la carpeta `infraestructura/produccion/privado/`. Evita `down -v` en producción porque elimina los volúmenes del proyecto.

## 4. Preparar Ubuntu y Docker

**Solo para un VPS nuevo.** La instalación se hizo como root en Ubuntu 24.04.5 LTS, arquitectura x86-64. El servidor tenía 2 vCPU, 3,8 GiB de RAM, 495 MiB de swap y 79 GiB de disco. Se han eliminado las líneas duplicadas al copiar los comandos.

### Clonar una sola vez y revisar el equipo

```bash
apt update && apt install -y git
cd /opt
git clone https://github.com/lovito99/gestioncapa.git
cd /opt/gestioncapa
cat /etc/os-release
uname -m
free -h
nproc
df -h /
```

### Instalar Docker Engine y el complemento Compose

El repositorio de paquetes usa `noble` para Ubuntu 24.04. Si utilizas otra versión, consulta la [instalación oficial de Docker para Ubuntu](https://docs.docker.com/engine/install/ubuntu/).

```bash
apt install -y ca-certificates curl
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: noble
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

apt update
apt install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
```

### Comprobar la instalación

```bash
docker --version
docker compose version
systemctl is-active docker
docker run --rm hello-world
docker ps
```

La terminal mostró Docker **29.10.2**, Compose **v5.8.1** y el servicio `active`. El contenedor de prueba se elimina al terminar.

## 5. DNS, cortafuegos y primer certificado

### Verificar los nombres antes de pedir HTTPS

```bash
for host in app api meet; do
  getent ahostsv4 "$host.cpppregion-cusco.com" | head -1
done
ss -tulpn
ufw status
echo "$SSH_CONNECTION" | awk '{print $4}'
```

Cada nombre debe resolver a `170.187.145.223`. El último comando muestra el puerto de la sesión SSH. Si está vacío o es distinto de 22, confirma el puerto real y adapta la primera regla antes de activar UFW.

| Puerto público | Destino | Motivo |
| --- | --- | --- |
| TCP 22 | SSH del VPS | Administración. Restringe el origen cuando sea posible. |
| TCP 80 | Nginx | Validación de Certbot y redirección 308 a HTTPS. |
| TCP 443 | Nginx | Portal, API y señalización de reuniones. |
| UDP 10000 | JVB | Audio, vídeo y pantalla desde cada navegador. |

### Habilitar UFW

Conserva la sesión SSH abierta y comprueba el acceso desde una segunda sesión antes de cerrar la primera. Revisa también el cortafuegos del proveedor. Docker solo debe publicar los puertos indicados en Compose. Consulta la [guía de UFW de Ubuntu](https://ubuntu.com/server/docs/how-to/security/firewalls/).

```bash
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 10000/udp
ufw show added
ufw enable
ufw status verbose
```

### Emitir un certificado para los tres nombres

Usa este bloque una vez, con TCP 80 libre y antes de levantar Nginx. Introduce el correo de avisos directamente en Certbot.

```bash
apt install -y certbot
certbot --version
certbot certonly --standalone --cert-name gestioncapa \
  -d app.cpppregion-cusco.com \
  -d api.cpppregion-cusco.com \
  -d meet.cpppregion-cusco.com
certbot certificates
systemctl is-active certbot.timer
```

Certbot 2.9.0 guardó `fullchain.pem` y `privkey.pem` bajo `/etc/letsencrypt/live/gestioncapa/`. Para las siguientes renovaciones se usa el directorio web de Nginx.

## 6. Configurar el proyecto

### Sincronizar el clon existente

En el primer despliegue, el administrador actualizó la copia del VPS hasta `5653e42`. El administrador ejecuta los comandos Git manualmente. Antes de actualizar, revisa los cambios locales y confirma que `main` corresponde a la publicación que vas a instalar.

```bash
cd /opt/gestioncapa
git status --short
git pull --ff-only origin main
git log -1 --oneline
git rev-parse HEAD
```

### Crear la configuración inicial en Bash

El bloque reproduce la configuración de aquella revisión y protege el archivo existente contra sobrescritura. Para otra publicación, ajusta el SHA y revisa que la subred esté libre. Si ya hay un `.env.production`, conserva su contenido y sigue la sección 10.

```bash
cd /opt/gestioncapa
(
  set -eC
  umask 077
  read -rp "Correo del administrador: " correoAdmin
  cat > .env.production <<EOF
dominioPortal=app.cpppregion-cusco.com
dominioApi=api.cpppregion-cusco.com
dominioSala=meet.cpppregion-cusco.com
ipVideo=170.187.145.223
ADMIN_EMAIL=$correoAdmin
registroImagenes=ghcr.io/lovito99
revision=5653e42b50524b5b3ab753a074ea83cd1596bb24
redPortal=172.29.232
EOF
)
```

### Preparar secretos y copiar el certificado

```bash
docker run --rm -v "$PWD:/app" -w /app node:24-bookworm-slim \
  node infraestructura/produccion/preparar.mjs
sh infraestructura/produccion/certificado.sh
sh infraestructura/produccion/compose.sh config --quiet
sh infraestructura/produccion/compose.sh config --services
```

El [preparador](../infraestructura/produccion/preparar.mjs) crea las claves que requiere la instalación inicial y conserva el archivo de claves existente. El [script del certificado](../infraestructura/produccion/certificado.sh) comprueba la vigencia y que la clave coincida antes de copiar ambos archivos a `privado/tls/`.

> **No compartas** `privado/.env`, `privado/backend.env`, claves privadas ni la salida completa de `config`. Para comprobar el despliegue usa `config --quiet` y `config --services`.

## 7. Arrancar por etapas y renovar HTTPS

### Descargar las siete imágenes externas

La función `operar` abrevia [compose.sh](../infraestructura/produccion/compose.sh), que carga los dos archivos de entorno y selecciona `compose.production.yml`. Vuelve a definirla cuando abras una sesión SSH.

```bash
cd /opt/gestioncapa
operar() { sh infraestructura/produccion/compose.sh "$@"; }
operar pull postgres redis nginx prosody jicofo jvb web
docker images
df -h /
free -h
operar up -d --wait postgres redis
operar up -d nginx
operar exec nginx nginx -t
```

Después de las siete descargas quedaban 68 GiB libres. En esta etapa Nginx puede devolver 502 porque faltan las aplicaciones de destino.

### Cambiar de standalone a webroot una sola vez

Con Nginx en marcha, [Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates) usa el directorio compartido de desafíos. El script posterior a la renovación copia el certificado, valida Nginx y lo recarga.

```bash
certbot reconfigure --cert-name gestioncapa --authenticator webroot \
  --webroot-path "$PWD/infraestructura/produccion/privado/acme" \
  --deploy-hook "sh $PWD/infraestructura/produccion/certificado.sh"
certbot renew --cert-name gestioncapa --dry-run --run-deploy-hooks
systemctl is-active certbot.timer
```

La simulación terminó correctamente. El mensaje `syntax is ok` seguido de `test is successful` confirma la validación del proxy, aunque Certbot lo muestre en la salida de error.

### Levantar Jitsi y las dos aplicaciones

```bash
operar up -d --wait --wait-timeout 180 prosody jicofo jvb web
curl -I https://meet.cpppregion-cusco.com/config.js
curl -I https://meet.cpppregion-cusco.com/libs/lib-jitsi-meet.min.js
```

Espera a que ambas imágenes del mismo SHA se hayan publicado en GHCR. Si el registro rechaza la descarga, revisa la sección 9 antes de continuar.

```bash
operar pull backend frontend
operar up -d --no-build --wait --wait-timeout 180
operar ps -a
```

Compose espera a PostgreSQL para ejecutar `node dist/scripts/migrate.js`. Cuando la tarea termina con código cero y Redis está disponible, puede arrancar el backend. El arranque del frontend es independiente.

## 8. Comprobar el servidor en funcionamiento

### Estado del VPS sin reiniciar servicios

```bash
cd /opt/gestioncapa
operar() { sh infraestructura/produccion/compose.sh "$@"; }
operar ps -a
operar exec nginx nginx -t
docker stats --no-stream
free -h
df -h /
systemctl is-active certbot.timer
```

### Rutas públicas desde otra red

```bash
curl -I http://app.cpppregion-cusco.com/
curl -I https://app.cpppregion-cusco.com/login
curl -fsS https://api.cpppregion-cusco.com/api/health
echo
curl -fsS https://app.cpppregion-cusco.com/api/health
echo
curl -I https://meet.cpppregion-cusco.com/config.js
curl -I https://meet.cpppregion-cusco.com/libs/lib-jitsi-meet.min.js
curl -sS -o /dev/null -w '%{http_code}\n' \
  https://api.cpppregion-cusco.com/api/legal/vigente
```

**Respuesta de salud esperada.** El siguiente bloque es la salida del servidor. Si lo pegas en Bash, aparecerá `command not found`. Los comandos `echo` separan el resultado del indicador de la consola.

```json
{"ok":true,"api":"v1","database":"ready","redis":"ready"}
```

### Resultados del 22 de diciembre

| Prueba | Resultado | Interpretación |
| --- | --- | --- |
| Portal por HTTP | 308 | Redirige a HTTPS. |
| Portal en `/login` | 200 | La página de acceso responde. |
| `/api/health` en app y api | 200 | El backend responde por los dos dominios. |
| Raíz de api, sin `/api/` | 404 | Comportamiento configurado en Nginx. |
| Configuración y biblioteca de meet | 200 | Los recursos web de Jitsi están disponibles. |
| `/api/legal/vigente` | 503 | Falta el paquete legal vigente. |

> **Pendiente para el registro.** La API devuelve `DOCUMENTO_LEGAL_NO_DISPONIBLE`. Hay que publicar los textos aprobados por la institución y repetir la prueba de registro y aceptación de agremiados e instructores.

## 9. Memoria y diagnóstico

![Memoria por contenedor en MiB al arrancar, con el mayor consumo en JVB y Jicofo](graficos/memoriaDocker.svg)

La suma de los nueve contenedores fue **629,31 MiB**. Los cuatro de Jitsi usaron **436,91 MiB**. La captura de `docker stats --no-stream` se tomó aproximadamente un minuto después del arranque de la API. El total excluye el sistema operativo y no permite estimar cuántas cámaras simultáneas admite el VPS.

### Qué revisar ante un error

| Síntoma | Acción |
| --- | --- |
| `denied` al descargar | Confirma que el flujo terminó, que el SHA existe para ambas imágenes y que tu cuenta tiene permiso de lectura. |
| 502 en app o meet | Revisa `operar ps -a`, el servicio de destino y los registros de Nginx. |
| `migrar` sale con un código distinto de 0 | Revisa PostgreSQL y el registro de migraciones antes de reiniciar el backend. |
| API sin `ready` | Comprueba PostgreSQL, Redis, Nginx y la validez del certificado. |
| La reunión abre sin audio o vídeo | Comprueba `ipVideo`, UDP 10000 en el VPS y el proveedor, JVB y el puente detectado por Jicofo. |

### Comandos de diagnóstico

Tras definir `operar` como en la sección 8, examina los registros en privado.

```bash
operar logs --tail 80 migrar backend frontend nginx
operar logs --tail 80 postgres redis
operar logs --tail 80 prosody jicofo jvb web
certbot certificates
ufw status verbose
```

Solo si el paquete es privado, ejecuta `docker login ghcr.io -u TU_USUARIO` con una cuenta autorizada. Introduce un token clásico con `read:packages` cuando Docker solicite la contraseña. Consulta la [guía de GHCR](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).

## 10. Actualizar y recuperar

**Procedimiento para la próxima publicación.** Programa una ventana sin reuniones ni escrituras. Documenta el SHA activo y conserva la configuración y las imágenes anteriores hasta verificar la nueva versión.

### Respaldar antes de cambiar

```bash
cd /opt/gestioncapa
operar() { sh infraestructura/produccion/compose.sh "$@"; }
umask 077
respaldo=$(mktemp -d /root/gestioncapa-XXXXXXXX)
operar exec -T postgres pg_dump -U gestioncapa -d gestioncapa -Fc \
  > "$respaldo/gestioncapa.dump"
operar exec -T postgres pg_restore --list \
  < "$respaldo/gestioncapa.dump" > /dev/null
```

La lectura del índice solo comprueba que el archivo se puede abrir. Conserva también copias coherentes de Redis y Prosody, `.env.production` y `privado/`. Cifra los respaldos, guárdalos fuera del VPS y ensaya una restauración aislada.

### Cambiar de revisión

1. Publica las dos imágenes del mismo commit. El administrador sincroniza el clon de la sección 6 cuando `main` coincide con el SHA publicado. Si utiliza el paquete de Actions, debe seguir la [guía de producción](produccion.md) en su carpeta de despliegue.
2. Cambia `revision` en `.env.production` al SHA publicado. Repite el preparador de la sección 6, conserva las claves y comprueba la configuración. Si falla una descarga, detente antes de parar la API.

```bash
operar config --quiet && operar pull backend frontend
```

3. Con ambas imágenes descargadas y el respaldo disponible, aplica la revisión y repite la sección 8.

```bash
operar stop backend
operar up -d --no-build --wait --wait-timeout 180
operar ps -a
```

Si cambiaron los archivos montados de Nginx o Prosody, sigue el procedimiento de recreación de la guía general. Si hay que volver atrás, comprueba primero la compatibilidad del esquema. Si es incompatible, restaura el respaldo en un entorno aislado y reconcilia las escrituras posteriores antes de mover el tráfico.

### Pruebas pendientes antes de recibir usuarios

- Probar acceso de administración, registro con textos vigentes y vista previa de un curso.
- Realizar una reunión desde dos redes distintas. Verificar admisión, audio, vídeo, pantalla y asistencia.
- Probar la recuperación de datos y los proveedores habilitados, como correo y Google.

## 11. Archivos y comandos de publicación

### Dónde está cada pieza en el VPS

El árbol resume los archivos relevantes del clon en `/opt/gestioncapa`. Los datos privados se generan en el servidor y se excluyen de Git.

```text
/opt/gestioncapa/
|-- compose.production.yml           Servicios, redes y volúmenes
|-- .env.production                  Dominios, IP, correo y revisión
|-- .github/workflows/imagenes.yml   Publicación en GitHub Actions
|-- backend/Dockerfile               Imagen de la API y migraciones
|-- frontend/Dockerfile              Imagen del portal
`-- infraestructura/
    |-- jitsi/gestioncapa.lua        Admisión de participantes
    `-- produccion/
        |-- compose.sh               Selección del entorno de producción
        |-- preparar.mjs             Preparación de secretos y Prosody
        |-- certificado.sh           Copia de TLS y recarga de Nginx
        |-- nginx.conf.template      Rutas de los tres dominios
        `-- privado/
            |-- .env                 Credenciales generadas
            |-- backend.env          SMTP, Google y otros proveedores
            |-- tls/                 Certificado y clave privada
            |-- acme/                Desafíos de renovación
            |-- firma/               Firma y autorizaciones
            |-- prosody/             Configuración de eventos
            `-- filtroMensajes.lua   Filtro descargado y comprobado
```

### Qué ejecuta GitHub Actions

Este extracto de [imagenes.yml](../.github/workflows/imagenes.yml) muestra cómo se crea cada etiqueta. GitHub proporciona las variables `GITHUB_*`. Estos comandos se ejecutan en el entorno de Actions y se muestran como referencia. En el VPS se usa `operar pull`.

```bash
npm install --include=dev --include=optional --no-audit
npm audit --audit-level=high
npm run typecheck
npm test
registro="ghcr.io/${GITHUB_REPOSITORY_OWNER,,}"
for servicio in backend frontend; do
  docker build --pull -f "$servicio/Dockerfile" \
    --label "org.opencontainers.image.source=$GITHUB_SERVER_URL/$GITHUB_REPOSITORY" \
    --label "org.opencontainers.image.revision=$GITHUB_SHA" \
    -t "$registro/gestioncapa-$servicio:$GITHUB_SHA" .
done
```

El flujo guarda el valor de `registro` en `registroImagenes` para los pasos siguientes. Tras empaquetar la configuración, superar la prueba aislada y autenticarse en GHCR, publica ambas imágenes.

```bash
for servicio in backend frontend; do
  docker push "$registroImagenes/gestioncapa-$servicio:$GITHUB_SHA"
done
```
