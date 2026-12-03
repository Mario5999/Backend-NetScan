# NetScan · Backend API

API REST en Node.js y Express consumida por el frontend Expo. El servidor registra cuentas, autentica sesiones, gestiona perfiles y guarda en PostgreSQL las mediciones, los análisis y el historial asociados a cada cuenta. El dispositivo toma las mediciones y calcula el resultado. Las alertas son datos de demostración.

- [Frontend Expo](https://github.com/Mario5999/Frontend-NetScan)
- [Esquema y migraciones PostgreSQL](https://github.com/Mario5999/BD-NetScan)
- [Estado HTTP del backend en Vercel](https://backend-net-scan.vercel.app/)
- [Endpoints y pruebas locales con Postman](POSTMAN.md)
- [Bitácora de configuración y pendientes](REPORTE_NETSCAN.md)

## Configuración y arranque local

1. Usa Node.js 20 o posterior y ejecuta `npm ci` desde este directorio.
2. Copia `.env.example` a `.env` y configura `DATABASE_URL` para PostgreSQL local. Conserva las credenciales únicamente en el entorno local.
3. Inicializa el esquema y aplica ambas migraciones según el README de base de datos.
4. Ejecuta `npm run db:check` para comprobar PostgreSQL y `npm run dev` para iniciar Express.

`GET /` muestra el estado HTTP del servidor. `GET /api` devuelve el índice de vistas. Las rutas privadas usan un token Bearer opaco. El valor `demo` del índice y las alertas de ejemplo no describen el alcance de las demás operaciones.

## Pruebas y alcance

`npm test` ejecuta el conjunto de pruebas locales. Las de integración requieren `TEST_DATABASE_URL` apuntando a una base de pruebas cuyo nombre termine en `_test`, con el esquema y las migraciones aplicadas.

La recuperación de contraseña tiene una comprobación de identidad pendiente en la revisión actual. Consulta la bitácora para seguir su estado antes de publicar el backend. El manifiesto `package.json` declara ISC. La copia local no incluye un archivo `LICENSE` del backend.
