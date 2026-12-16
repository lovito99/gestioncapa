# Plan de HU-31

1. Probar los eventos, la autorización y la lectura con la API real.
2. Guardar avisos personales con fecha de creación y lectura, deduplicados
   por usuario, evento y tipo. Reutilizar la selección de inscritos de HU-24.
3. Incorporar consultas por cursor y lectura idempotente al módulo de notificaciones.
4. Implementar la campana, los destinos internos y la simulación MSW.
5. Verificar navegación, persistencia, tipos y regresiones y documentar la API.
