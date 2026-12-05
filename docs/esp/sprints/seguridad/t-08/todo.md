# Seguimiento de T-08

- [x] Integrar Helmet, CORS de un solo origen y control de HTTPS mediante el proxy configurado.
- [x] Completar la revisión de entradas activas y usar Zod en los formatos pendientes.
- [x] Registrar `accesoFallido` y `accionAdministrativa`.
- [x] Rotar las credenciales reutilizadas en PostgreSQL y Redis locales. Los servicios conservan sus volúmenes y rechazan las claves anteriores.
- [x] Resolver tres hallazgos altos. La verificación final de npm informó cero vulnerabilidades.
- [x] Verificar tipos, 832 pruebas unitarias y de servidor, y 461 pruebas de integración con servicios aislados.
- [x] Comprobar por TLS local la respuesta de la API, los encabezados de Helmet y el rechazo del HTTP directo.
- [ ] Ejecutar el build manual.
- [ ] Antes de publicar, verificar TLS, enrutamiento y conservación de registros en el entorno de destino. Confirmar rotación en otros entornos si reutilizaron las claves anteriores.

Sigue la [guía de despliegue y rotación](despliegue.md).
