# Despliegue HTTPS y credenciales de T-08

## Producción

El ejemplo usa un proxy de borde y los dos procesos en el mismo servidor.
Configura el secreto de cada servicio en el gestor de secretos o en un archivo
de entorno privado. Configura también el colector para guardar stdout del
backend con permisos restringidos. Busca los eventos por `evento`, `reqId` y
`estado`. `accionAdministrativa` añade `actorId`.

| Proceso | Configuración de ejemplo |
|---|---|
| Backend | `NODE_ENV=production`, `HOST=127.0.0.1`, `FRONTEND_URL=https://aula.example.org`, `proxyHttpsConfiable=127.0.0.1` |
| Frontend | `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=3000`, `VITE_API_URL=/api`, `VITE_BACKEND_URL=https://aula.example.org` |

El proxy emite una redirección en HTTP y sirve un certificado válido para el
dominio en HTTPS. Limita el acceso directo a ambos procesos mediante loopback o
la red privada del proxy. El valor de `proxyHttpsConfiable` corresponde a la IP
que conecta con el backend. Si los procesos usan una red privada, ajusta los
hosts, la IP del proxy y las reglas de acceso a esa red.

Ejemplo de Nginx. Sustituye los dominios y las rutas de certificado por los
valores del despliegue. Las rutas de API pasan directamente a Fastify. Express
sirve el frontend y consulta la API HTTPS pública para las vistas previas del
catálogo.

```nginx
log_format gestioncapa '$remote_addr $request_method $status $request_time';

server {
    listen 80;
    server_name aula.example.org;
    access_log /var/log/nginx/gestioncapa.log gestioncapa;
    return 308 https://aula.example.org$request_uri;
}

server {
    listen 443 ssl;
    server_name aula.example.org;
    ssl_certificate /ruta/al/fullchain.pem;
    ssl_certificate_key /ruta/a/privkey.pem;
    access_log /var/log/nginx/gestioncapa.log gestioncapa;
    client_max_body_size 8m;

    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}
```

El formato de acceso evita registrar la consulta del callback de Google.
Aplica el mismo criterio a cada capa que reciba el callback.
Configura los webhooks de Jitsi y pagos con el dominio HTTPS y la ruta
correspondiente. Fuentes del ejemplo de proxy y hooks HTTP.
[Nginx](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header) ·
[Fastify](https://fastify.dev/docs/latest/Reference/Hooks/#onrequest)

Antes de publicar, comprueba la redirección HTTP, el certificado y su cadena con
un cliente normal, la salud por `/api/health`, una vista previa pública `/c/:id`,
los orígenes CORS permitido y ajeno y la presencia de eventos de auditoría tras
un rechazo de acceso y una operación administrativa. Confirma desde otra
máquina que los puertos de ambos procesos solo sean accesibles desde el proxy.

## Rotación local

1. Identifica qué PostgreSQL y Redis usa `backend/.env` y qué volúmenes montan.
   Si otro proyecto ocupa el puerto, configura un puerto propio en
   `POSTGRES_PORT` y `DB_PORT` de GestionCapa. Mantén los datos en los volúmenes
   existentes `gestioncapa_postgres_data` y `gestioncapa_redis_data`.
2. Genera dos claves diferentes y actualiza `DB_PASSWORD`, `REDIS_PASSWORD` y
   la contraseña de `REDIS_URL` dentro del archivo privado. Mantén su permiso
   de lectura restringido. Si Redis usa otro puerto, configura también
   `REDIS_PORT` y el puerto de `REDIS_URL`.
3. En PostgreSQL existente, abre `psql` desde el contenedor con un usuario
   autorizado y ejecuta `\password gestiondecapacitacion` para solicitar la
   clave de forma interactiva. Si el rol configurado es otro, usa ese nombre.
   PostgreSQL aplica `POSTGRES_PASSWORD` al inicializar un volumen vacío.
4. Si los nombres de contenedor pertenecen a una instalación anterior con
   `docker run`, detén y renombra esos contenedores antes de arrancar Compose
   con los volúmenes existentes. Usa
   `docker compose --env-file backend/.env up -d --wait` para aplicar las
   credenciales Redis locales y levantar los servicios.
5. Verifica por TCP que ambos servicios acepten la clave nueva y rechacen la
   anterior. Actualiza los consumidores y reinicia el backend. Para un
   servicio gestionado, rota la credencial en el proveedor y verifica sus
   consumidores antes del despliegue. Si alguien reutilizó la antigua clave
   de ejemplo, cámbiala también en ese entorno.

La contraseña anterior figura en el historial de Git. La rotación invalida
ese valor en cada servicio donde se aplica.
