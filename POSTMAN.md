# API de prueba para Postman

Este backend expone respuestas de prueba para las vistas de NetScan. No se conecta a la aplicación móvil, base de datos, correo ni servicios externos. Los cambios no se guardan y las respuestas con `demo: true` no representan autenticación ni operaciones reales.

## Iniciar el servidor

Desde `Backend`:

```powershell
npm start
```

Servidor local predeterminado: `http://localhost:3000`. Se puede cambiar el puerto con la variable `PORT`.

Todos los endpoints están bajo `/api/vistas`. El endpoint `GET /api` devuelve el índice de rutas disponibles.

## Rutas por vista

| Vista | Método y ruta | Prueba |
|---|---|---|
| inicio-sesion | `POST /api/vistas/inicio-sesion` | JSON: `{"email":"alex@example.com","password":"password123"}` |
| registro | `POST /api/vistas/registro` | JSON: `{"firstName":"Alex","lastName":"Morgan","email":"alex@example.com","birthDate":"1995-06-24","password":"password123","confirmation":"password123","termsAccepted":true}` |
| recuperación de contraseña | `POST /api/vistas/recuperar-contrasena/solicitar`, `GET /api/vistas/recuperar-contrasena/validar/DEMO-TOKEN-NO-VALIDO`, `POST /api/vistas/recuperar-contrasena/cambiar` | Solicitar JSON: `{"email":"alex@example.com"}`; validar con el token devuelto; cambiar JSON: `{"token":"DEMO-TOKEN-NO-VALIDO","password":"password123","confirmation":"password123"}` |
| inicio | `GET /api/vistas/inicio` | Devuelve datos simulados del panel |
| red (escaneo) | `GET /api/vistas/red/escaneo` o `POST /api/vistas/red/escaneo` | POST devuelve resultado simulado |
| red (dispositivos) | `GET /api/vistas/red/dispositivos?q=Pixel&estado=Conocido` | Filtros opcionales `q` y `estado` |
| red (canales) | `GET /api/vistas/red/canales` o `POST /api/vistas/red/canales/analizar` | Devuelve canales y recomendación simulados |
| red (detalles) | `GET /api/vistas/red/detalles` | Devuelve datos simulados de la red |
| alertas | `GET /api/vistas/alertas` o `POST /api/vistas/alertas/leidas` | La acción de marcar leídas no persiste |
| historial-escaneos | `GET /api/vistas/historial-escaneos` | Devuelve historial simulado |
| perfil | `GET /api/vistas/perfil` o `PATCH /api/vistas/perfil/preferencias` | PATCH acepta booleanos `darkMode` y `notifications`, sin guardar |
Para solicitudes con cuerpo, usar `Content-Type: application/json`. Los errores de validación devuelven un estado HTTP 400 y un objeto `error`.
