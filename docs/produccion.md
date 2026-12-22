# GestionCapa en un servidor Docker

## Qué necesitas

- Un servidor Linux **x86-64** con Docker Engine y Compose v2.24.4 o posterior. El flujo genera imágenes para linux/amd64. Confirma la capacidad con el número de cámaras y reuniones simultáneas esperado, especialmente la salida de red del videobridge.
- Una IPv4 pública y tres registros DNS A hacia esa dirección. Los ejemplos usan `app.example.org`, `api.example.org` y `meet.example.org`. Si hay NAT, reenvía los puertos. Usa DNS directo para el vídeo.
- TCP 80 y 443 para Nginx y UDP 10000 para Jitsi. Restringe SSH al equipo administrador. PostgreSQL, Redis, Fastify, Express y las interfaces administrativas de Jitsi quedan en redes Docker.
- Un certificado TLS de confianza con **los tres subdominios** y su clave privada. Prepara su renovación. Por ejemplo, puedes usar un certificado de Let's Encrypt con validación DNS.
- Correo del primer administrador, acceso a GitHub Actions y lectura de los paquetes en GHCR. El servidor necesita descargar las imágenes y, la primera vez, un módulo de Prosody de GitHub.
- Almacenamiento persistente, copias cifradas fuera del servidor y acceso restringido a los registros. Prueba la restauración antes de recibir datos reales.

Esta configuración inicia una base propia vacía y conserva los volúmenes de desarrollo por separado. Para migrar datos existentes, ensaya primero su restauración y revisa el historial SQL. El despliegue no ejecuta semillas.

## 1. Publicar las imágenes

Desde la raíz verifica manualmente `npm run build`. Una vez integrado el cambio en `main` mediante el flujo Git manual del proyecto, abre **GitHub Actions → Imágenes de producción → Run workflow** y selecciona `main`.

El flujo ejecuta tipos, auditoría y pruebas. Construye `gestioncapa-backend` y `gestioncapa-frontend`, arranca una instalación temporal con TLS de prueba y verifica las rutas principales antes de publicar en GHCR. Cada imagen se etiqueta con el SHA completo del commit. El repositorio instala rangos npm sin versionar el lockfile. Conserva los digest publicados y evita reconstruir una etiqueta ya desplegada.

Descarga el artefacto `produccion-<SHA>`, extrae el ZIP y copia `produccion.tar.gz` al servidor. El resumen del flujo contiene `revision`. El paquete incluye las plantillas y el módulo propio de admisión de Prosody. Las imágenes de Jitsi permanecen en GHCR de Jitsi.

## 2. Preparar el servidor

Ejecuta los comandos desde una carpeta exclusiva del despliegue. En la primera instalación:

```bash
tar -xzf produccion.tar.gz
cp -n .env.production.example .env.production
```

Asigna `dominioPortal` al frontend, `dominioApi` al backend y `dominioSala` a Jitsi. Las vistas previas y Prosody consultan `https://api.example.org/api/`. El navegador conserva las llamadas a `/api/` en el portal para mantener las cookies y el retorno de Google en `https://app.example.org/api/auth/google/callback`. El dominio de la API devuelve 404 fuera de `/api/`.

Completa `.env.production` con los dominios sin protocolo, la IPv4 pública del vídeo, el correo y el SHA de las imágenes. Ajusta `registroImagenes` si publicas desde otra cuenta. Elige un prefijo privado libre para `redPortal`, sin solaparlo con la red local, VPN u otras redes Docker. Se reserva la IP terminada en .2 para el proxy HTTPS de confianza.

Ejecuta el preparador desde esa misma carpeta. Puedes usar Node 24 instalado con `node infraestructura/produccion/preparar.mjs` o usar Docker:

```bash
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/app" -w /app \
  node:24-bookworm-slim node infraestructura/produccion/preparar.mjs
```

El preparador genera claves aleatorias distintas en `infraestructura/produccion/privado/.env`, conserva las existentes y configura el control de admisión y la asistencia por HTTPS. Comprueba el SHA-256 del filtro oficial de mensajes de Prosody. Protege la carpeta `privado/` y respáldala junto con `.env.production`. Consulta `ADMIN_PASSWORD` solo desde una sesión privada para el primer ingreso. Evita exportar variables homónimas en el shell porque tienen prioridad en Compose.

- Si Certbot ya emitió el certificado con el nombre `gestioncapa`, ejecuta como root `sh infraestructura/produccion/certificado.sh` antes del primer arranque. El script comprueba que el certificado no haya vencido y que la clave coincida, y copia los archivos desde `/etc/letsencrypt/live/gestioncapa/`. Si usas otro proveedor, instala copias reales de `fullchain.pem` y `privkey.pem` bajo `infraestructura/produccion/privado/tls/`. Restringe la clave a su propietario y recarga Nginx tras cada renovación.
- Configura SMTP, Google, pagos, YouTube u otros proveedores contratados en `privado/backend.env` según `backend/.env.example` del repositorio. Los servicios opcionales quedan desactivados por defecto. No copies el entorno de desarrollo.
- Para certificados oficiales, instala la firma autorizada y su registro en `privado/firma/` como `firma.png` y `autorizaciones.json`, legibles por UID 1000. Sin una autorización válida la emisión sigue siendo de demostración.

## 3. Iniciar y verificar

Para paquetes privados ejecuta `docker login ghcr.io -u TU_USUARIO` e introduce un token con `read:packages` cuando Docker lo solicite. Consulta la [guía de GHCR](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry). Usa una cuenta con acceso a ambos paquetes.

```bash
operar() { sh infraestructura/produccion/compose.sh "$@"; }
operar config --quiet
operar pull
operar up -d --no-build --wait --wait-timeout 180
operar ps -a
operar exec nginx nginx -t
```

El proyecto Compose se llama `gestioncapa-produccion`. El contenedor `migrar` debe terminar con código cero antes de iniciar la API. Quedan nueve servicios en ejecución. El backend comprueba PostgreSQL y Redis a través de Nginx. El frontend conserva Express para generar las vistas previas. Jicofo comprueba que haya un puente de vídeo operativo.

### Renovación de Let's Encrypt con Nginx en ejecución

Si emitiste el certificado con `certbot certonly --standalone`, pasa a `webroot` una vez que Nginx atienda el puerto 80. Desde la raíz estable del despliegue, con Certbot 2.3 o posterior y como root, ejecuta:

```bash
certbot reconfigure --cert-name gestioncapa --authenticator webroot \
  --webroot-path "$PWD/infraestructura/produccion/privado/acme" \
  --deploy-hook "sh $PWD/infraestructura/produccion/certificado.sh"
certbot renew --cert-name gestioncapa --dry-run --run-deploy-hooks
systemctl is-active certbot.timer
```

Nginx sirve el desafío HTTP de los tres subdominios en `/.well-known/acme-challenge/` y redirige las demás rutas HTTP a HTTPS. Certbot prueba las opciones antes de guardarlas. El comando de renovación de prueba ejecuta el script con el certificado activo. En renovaciones posteriores, el script actualiza las copias privadas, valida Nginx y recarga su configuración. Si cambia la ubicación del despliegue, vuelve a configurar las rutas. Consulta la [guía de renovación de Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates).

### Pruebas externas

Sustituye los dominios y comprueba desde otra red:

```bash
curl -I http://app.example.org/
curl -fsS https://api.example.org/api/health
curl -fsS https://meet.example.org/config.js -o /dev/null
```

Espera una redirección 308, `database` y `redis` en `ready` y respuesta correcta de Jitsi. Verifica el inicio de sesión y la vista previa de un curso publicado. Realiza una reunión con dos dispositivos en redes distintas, admite un invitado y revisa audio, vídeo, pantalla y asistencia. La prueba de imágenes no valida la conectividad UDP pública.

Para diagnosticar, revisa `operar logs --tail 80 migrar backend nginx` y `operar logs --tail 80 prosody jicofo jvb web`. Evita compartir los registros y la salida completa de `config`, que contiene claves. Supervisa HTTPS, los estados de salud, errores, espacio de disco y ancho de banda.

## 4. Actualizar y recuperar

1. Reserva una ventana sin reuniones. Conserva el paquete anterior, su SHA, las claves, la configuración y una copia consistente de los datos. Para PostgreSQL, con acceso protegido, usa `operar exec -T postgres pg_dump -U gestioncapa -d gestioncapa -Fc > respaldo.dump`. Guarda también los volúmenes de Redis y Prosody según la política de recuperación.
2. Descomprime el paquete nuevo en la misma carpeta. Conserva `.env.production` y `privado/`. Cambia `revision`, repite el preparador y valida `operar config --quiet`. Descarga las imágenes antes de detener la aplicación con `operar pull backend frontend`.
3. Detén escrituras con `operar stop backend`. Ejecuta `operar up -d --no-build --wait --wait-timeout 180`. Si cambiaste los archivos montados de Nginx o Prosody, recrea esos servicios con `operar up -d --force-recreate --no-deps nginx prosody` y vuelve a verificar el puente. Repite las pruebas de aceptación.
4. Si falla la actualización, detén el backend y comprueba si cambió el esquema. Con esquema compatible, recupera el paquete y la revisión anteriores y repite el arranque. Si se aplicaron migraciones que la versión anterior desconoce, restaura primero la copia validada en un entorno aislado. Reconcilia las escrituras posteriores antes de cambiar el tráfico. No edites el historial SQL ni uses `down -v` en producción.
