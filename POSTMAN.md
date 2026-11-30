# API de NetScan

El backend guarda en PostgreSQL las cuentas, el hash y vencimiento de una única sesión activa por cuenta, perfiles, capturas Wi-Fi, análisis enviados por la app, historial y escaneos de dispositivos. El tema y las notificaciones se guardan localmente en el dispositivo. El análisis de red se calcula en el teléfono; el servidor valida y almacena el resultado recibido.

Las contraseñas se almacenan con `scrypt`, nunca en texto plano. La base conserva el hash del token de sesión y su vencimiento; las sesiones duran 24 horas. Las rutas de cuenta y datos privados requieren `Authorization: Bearer <token>`. El usuario se obtiene de esa sesión, nunca de un campo recibido en el cuerpo. Los listados filtran por propietario y cada nuevo envío crea un registro de historial.

Las alertas siguen siendo de demostración y no se guardan por usuario.

## Iniciar el servidor

Desde `Backend`:

```powershell
npm run dev
```

Configura `DATABASE_URL` en `Backend/.env` y prepara las tablas con el esquema de `Base de datos/postgresql_schema.sql`. El servidor usa `http://localhost:3100` de forma predeterminada. `GET /` comprueba que el proceso responde.

## Iniciar sesión y autenticar solicitudes

1. Registra una cuenta con `POST /api/vistas/registro`.
2. Inicia sesión con `POST /api/vistas/inicio-sesion`; la respuesta contiene un token.
3. En rutas protegidas agrega `Authorization: Bearer <token>`.
4. Cierra sesión con `POST /api/vistas/inicio-sesion/cerrar`.

Registro de ejemplo:

```json
{"firstName":"Alex","lastName":"Morgan","email":"alex@example.com","birthDate":"1995-06-24","password":"password123","confirmation":"password123","termsAccepted":true}
```

Inicio de sesión:

```json
{"email":"alex@example.com","password":"password123"}
```

## Rutas privadas

| Vista | Método y ruta | Función |
| --- | --- | --- |
| `inicio` | `GET /api/vistas/inicio` | Última captura de canales del usuario o estado vacío. |
| `red` | `GET/POST /api/vistas/red/escaneo` | Guarda y consulta mediciones y análisis local enviados por el teléfono. |
| `red` | `GET /api/vistas/red/dispositivos?q=...` | Dispositivos del último escaneo de ese usuario; `q` filtra por IP, nombre o puerto. |
| `red` | `POST /api/vistas/red/dispositivos` | Crea un escaneo nuevo con los dispositivos enviados por la app. |
| `red` | `GET/POST /api/vistas/red/canales` | Guarda o consulta capturas/análisis de canales del usuario. El POST es `/canales/analizar`. |
| `red` | `GET /api/vistas/red/detalles` | Última captura Wi-Fi del usuario. |
| `historial-escaneos` | `GET /api/vistas/historial-escaneos` | Historial de canales del usuario, hasta 100 registros por respuesta. |
| `perfil` | `GET/PATCH /api/vistas/perfil` | Lee y actualiza el perfil autenticado. |

## Recuperación de contraseña

`POST /api/vistas/recuperar-contrasena/solicitar` valida que el correo exista en `users`; una cuenta inexistente responde HTTP 404 y no continúa el flujo. Después, `POST /api/vistas/recuperar-contrasena/generar` crea un token temporal de un solo uso, guarda solo su hash y vence a los 10 minutos. `GET /api/vistas/recuperar-contrasena/validar/:token` valida el token; `POST /api/vistas/recuperar-contrasena/cambiar` acepta el cambio solo si el token existe y no venció, actualiza el hash de contraseña y lo invalida.

Como todavía no hay proveedor de correo, el endpoint de generación solo devuelve el token cuando el backend está en desarrollo local (`NODE_ENV` distinto de `production`). En producción responde HTTP 503 hasta integrar correo; no se expone el token en una respuesta pública.

Ejemplos de datos que envía la app:

```json
{"devices":[{"ip":"192.168.1.8","name":"Equipo local","ports":[80,443],"isGateway":false}]}
```

El escaneo de canales incluye las redes detectadas, `currentConnection`, `channelAnalysis` y `localAnalysis`. El backend guarda el contenido recibido; no realiza el análisis de radio ni explora la red local.

## Datos de ejemplo

`Base de datos/postgresql_seed.sql` es opcional. Crea la cuenta local `demo@netscan.local` con contraseña `netscan-demo-password` y registros demostrativos. No uses esas credenciales fuera de una base local.

Las cuentas que solo existan en el antiguo archivo `.local-cache/accounts.json` no se importan mediante el esquema; al empezar con la base nueva hay que crear una cuenta en PostgreSQL.
