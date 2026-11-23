# API de prueba para Postman

Este backend expone respuestas de prueba para las vistas de NetScan. No se conecta a la aplicación móvil, base de datos, correo ni servicios externos. Los cambios no se guardan y las respuestas con `demo: true` no representan autenticación ni operaciones reales.

## Iniciar el servidor

Desde `Backend`:

```powershell
npm run dev
```

Servidor local predeterminado: `http://localhost:3100`. Se puede cambiar el puerto con la variable `PORT`.
Para comprobar que funciona, envía `GET http://localhost:3100/`; debe responder `¡Backend funcionando correctamente!`.

Todos los endpoints están bajo `/api/vistas`. El endpoint `GET /api` devuelve el índice de rutas disponibles.

## Rutas por vista

| Vista | Método y ruta | Prueba |
|---|---|---|
| inicio-sesion | `POST /api/vistas/inicio-sesion` | JSON: `{"email":"alex@example.com","password":"password123"}` |
| registro | `POST /api/vistas/registro` | JSON: `{"firstName":"Alex","lastName":"Morgan","email":"alex@example.com","birthDate":"1995-06-24","password":"password123","confirmation":"password123","termsAccepted":true}` |
| recuperación de contraseña | `POST /api/vistas/recuperar-contrasena/solicitar`, `GET /api/vistas/recuperar-contrasena/validar/DEMO-TOKEN-NO-VALIDO`, `POST /api/vistas/recuperar-contrasena/cambiar` | Solicitar JSON: `{"email":"alex@example.com"}`; validar con el token devuelto; cambiar JSON: `{"token":"DEMO-TOKEN-NO-VALIDO","password":"password123","confirmation":"password123"}` |
| inicio | `GET /api/vistas/inicio` | Devuelve datos simulados del panel |
| red (escaneo) | `GET /api/vistas/red/escaneo` o `POST /api/vistas/red/escaneo` | GET informa disponibilidad simulada. POST analiza las mediciones del teléfono, por ejemplo `{"connected":true,"signalDbm":-56,"frequencyMhz":5180}`. `signalDbm` y `frequencyMhz` son opcionales; no envíes SSID, BSSID ni contraseña. El tipo de cifrado no se puede verificar con estas mediciones y se informa como no evaluado. |
| red (dispositivos) | `GET /api/vistas/red/dispositivos?q=Pixel&estado=Conocido` | Filtros opcionales `q` y `estado` |
| red (canales) | `GET /api/vistas/red/canales` o `POST /api/vistas/red/canales/analizar` | Devuelve canales y recomendación simulados |
| red (detalles) | `GET /api/vistas/red/detalles` | Devuelve datos simulados de la red |
| alertas | `GET /api/vistas/alertas` o `POST /api/vistas/alertas/leidas` | La acción de marcar leídas no persiste |
| historial-escaneos | `GET /api/vistas/historial-escaneos` | Devuelve historial simulado |
| perfil | `GET /api/vistas/perfil`, `PATCH /api/vistas/perfil`, `PATCH /api/vistas/perfil/preferencias`, `POST /api/vistas/perfil/contrasena`, `DELETE /api/vistas/perfil/cuenta` | `PATCH /api/vistas/perfil`: JSON `{"name":"Alex Morgan","photoUri":"file:///foto.jpg"}`; solo valida, responde HTTP 501 y no guarda. La contraseña requiere `{"currentPassword":"password123","password":"newPassword123","confirmation":"newPassword123"}`; valida los campos, pero responde HTTP 501 porque no hay sesión ni almacenamiento. La eliminación de cuenta también responde HTTP 501 sin eliminar datos. Preferencias valida booleanos y tampoco persiste. |
Para solicitudes con cuerpo, usar `Content-Type: application/json`. Los errores de validación devuelven un estado HTTP 400 y un objeto `error`.
