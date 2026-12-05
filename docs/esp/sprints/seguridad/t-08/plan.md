# Plan de T-08

1. Revisar los endpoints, la matriz de permisos, el origen del frontend y las
   referencias a credenciales de PostgreSQL y Redis.
2. Completar la validación Zod en las entradas pendientes y aplicar el control
   de HTTPS y CORS en los plugins HTTP.
3. Registrar rechazos de acceso y acciones administrativas con metadatos
   permitidos. Verificar el contenido de las líneas emitidas.
4. Generar credenciales locales independientes, conservar los volúmenes durante
   la rotación y comprobar la autenticación con la clave nueva y la anterior.
5. Resolver las alertas altas o críticas del árbol npm y verificar tipos,
   pruebas unitarias e integración con servicios aislados.
6. Dejar el build manual y la verificación del certificado y del proxy público
   como pasos de la entrega y el despliegue, respectivamente.
