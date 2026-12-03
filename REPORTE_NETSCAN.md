# NetScan — Bitácora de correcciones y guía de despliegue

**Fecha de revisión:** 30 de noviembre de 2026

Este reporte reúne las incidencias revisadas y los pasos para volver a preparar los tres componentes del proyecto.

| Componente | Ubicación | Destino |
| --- | --- | --- |
| App Android (Expo / React Native) | `C:\N` | APK generado con EAS Build |
| Backend (Node.js / Express) | Carpeta `Backend`, rama `master` | Vercel |
| Esquema y migraciones PostgreSQL | Carpeta `Base de datos`, junto a `Backend` | Render Postgres |

El perfil de compilación de la app apunta a `https://backend-net-scan.vercel.app/`. El repositorio Git del backend es [Backend-NetScan](https://github.com/Mario5999/Backend-NetScan).

## 1. Errores revisados y solución

| Síntoma | Causa y solución |
| --- | --- |
| Postman devolvía `404 ROUTE_NOT_FOUND` al probar el registro | La petición usaba `GET`. El registro se hace con `POST /api/vistas/registro` y un cuerpo JSON. |
| La app mostraba «Ocurrió un error interno» al registrarse | El log mostró «Se requiere SSL/TLS». El pool del backend activa TLS con `DATABASE_SSL=true`. Desde Vercel, `DATABASE_URL` debe apuntar a la URL externa de Render. |
| El escaneo local terminaba, pero fallaban la sincronización y el historial | PostgreSQL devolvía `42P01` porque faltaba `analysis_runs`. La migración `001_analysis_runs.sql` crea esa tabla y agrega `analysis_run_id` a `wifi_captures` y `device_scans`. |
| Recuperación mostraba «La recuperación requiere un servicio de correo configurado» | La ruta anterior devolvía `503` en producción. Se añadió un flujo con código de respaldo y un flujo autenticado que usa la sesión que envía el APK. El estado del código actual se detalla en la sección 5. |
| Recuperación mostraba «Ingresa tu código de recuperación» | En esa versión, `POST /generar` exigía el código incluso con sesión. El APK solo envía el correo en el cuerpo, pero añade la cabecera `Authorization` si tiene sesión guardada. Se implementó y probó la emisión con una sesión vigente de la misma cuenta. |
| En Canales, aparecía «—» para 2.4 GHz y canal 36 para 5 GHz | El teléfono estaba conectado a 5 GHz. Cambiar la banda analizada cambia los resultados que se muestran. |
| En Inicio, «Red actual» mostraba canal 36 y la recomendación indicaba «No disponible» | La primera tarjeta lee el canal de la conexión. La segunda usa un análisis de 2.4 GHz. El ajuste de esa tarjeta fue revertido a petición del usuario. |

## 2. Preparar PostgreSQL en Render

1. Crea o abre la instancia de PostgreSQL en Render. En **Info**, identifica el nombre de la base y copia la **External Database URL** para Vercel.
2. Abre una sesión con el **PSQL Command** que ofrece Render. Ese comando incluye credenciales. Guárdalas en un lugar privado y evita pegarlas en Git, capturas o reportes. Las conexiones externas requieren TLS. [Conexión a Render Postgres](https://render.com/docs/postgresql-creating-connecting)
3. Dentro de `psql`, confirma el destino antes de aplicar cambios.

   ```sql
   SELECT current_database(), current_schema();
   ```

4. Para una **base nueva**, carga el esquema inicial y después ambas migraciones. Ajusta las rutas si moviste el proyecto.

   ```text
   \set ON_ERROR_STOP on
   \i 'C:/Users/capit/Desktop/Proyecto Seguridad Informatica/Base de datos/postgresql_schema.sql'
   \i 'C:/Users/capit/Desktop/Proyecto Seguridad Informatica/Base de datos/migrations/001_analysis_runs.sql'
   \i 'C:/Users/capit/Desktop/Proyecto Seguridad Informatica/Base de datos/migrations/002_recovery_codes.sql'
   ```

   Para una **base existente**, conserva los datos y aplica las migraciones pendientes. `002_recovery_codes.sql` agrega `users.recovery_code_hash`. En la sesión compartida se vio `ALTER TABLE` al aplicarla a `netscan_e3zo`. El archivo `postgresql_seed.sql` contiene datos de ejemplo y es para pruebas.

5. Confirma que las piezas estén disponibles en el esquema que usa el backend.

   ```sql
   SELECT to_regclass('analysis_runs');
   SELECT table_name, column_name
   FROM information_schema.columns
   WHERE table_schema = current_schema()
     AND (table_name, column_name) IN (
       ('wifi_captures', 'analysis_run_id'),
       ('device_scans', 'analysis_run_id'),
       ('users', 'recovery_code_hash')
     )
   ORDER BY table_name;
   ```

Desde `Backend` también puedes aplicar un archivo SQL usando el script del proyecto. Este comando usa la configuración de base de datos del proceso o del `.env` local. Confirma primero que apunta a la instancia correcta.

```powershell
npm.cmd run db:check
npm.cmd run db:setup -- "../Base de datos/migrations/001_analysis_runs.sql"
```

## 3. Publicar el backend en Vercel

**Antes de publicar la revisión actual, corrige el pendiente de recuperación de contraseña** descrito en la sección 5.

1. Importa o abre el repositorio `Mario5999/Backend-NetScan` en Vercel. En este proyecto, el push documentado se hizo a `master`. Confirma que Vercel tenga esa rama configurada para producción. `vercel.json` dirige las peticiones a `src/app.js`. [Despliegues desde Git](https://vercel.com/docs/git)
2. En **Settings → Environment Variables**, configura las variables para el entorno del despliegue.

   | Variable | Valor |
   | --- | --- |
   | `DATABASE_URL` | URL externa de la instancia PostgreSQL de Render |
   | `DATABASE_SSL` | `true` |

3. Aplica las migraciones pendientes en Render antes de publicar código que dependa de ellas. Revisa los cambios del backend y haz push a producción.

   ```powershell
   npm.cmd ci
   npm.cmd test
   git status -sb
   git push origin master
   ```

   `git push` envía commits ya creados. El reporte conserva como referencia el push confirmado a `9c6e98d`. Si solo cambiaste variables, haz **Redeploy** desde Vercel para que el despliegue las lea. [Variables de Vercel](https://vercel.com/docs/environment-variables) · [Gestionar despliegues](https://vercel.com/docs/deployments/managing-deployments)

4. Comprueba que el despliegue esté listo, que el dominio sirva el commit esperado y que `GET /` responda `200`. Esa página confirma que Express responde. Para comprobar PostgreSQL usa `npm.cmd run db:check` con las credenciales del entorno correspondiente o realiza la prueba de registro.

## 4. Compilar e instalar el APK

En `C:\N`, el perfil `preview` ya usa distribución interna y `android.buildType: apk`. También fija `EXPO_PUBLIC_API_URL` a la URL de Vercel y `EXPO_PUBLIC_ALLOW_LOCAL_HTTP=false`. Si cambias el dominio, revisa ese perfil antes de compilar para que el APK apunte al correcto. Las variables `EXPO_PUBLIC_*` de la app son para configuración pública. Las credenciales de PostgreSQL pertenecen al backend.

```powershell
Set-Location 'C:/N'
npm.cmd ci
npx.cmd expo lint
npx.cmd tsc --noEmit
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest build --platform android --profile preview
```

Usa la cuenta de Expo vinculada al proyecto. Cuando EAS termine, abre el enlace del build, descarga el archivo `.apk` e instálalo en el teléfono. Para actualizar una instalación existente, conserva el identificador `com.mario5999.NetScan` y la misma firma Android. Abre la app, concede los permisos de escaneo Wi‑Fi que solicite y prueba el flujo del apartado siguiente. [Generar e instalar APK con EAS](https://docs.expo.dev/build-reference/apk/)

## 5. Verificación y pendientes antes de una nueva entrega

### Registro, acceso y escaneos

- En Postman, usa `POST https://backend-net-scan.vercel.app/api/vistas/registro` con **Body → raw → JSON**. Cambia el correo de prueba si ya lo usaste.

  ```json
  {
    "firstName": "Alex",
    "lastName": "Prueba",
    "email": "netscan.prueba01@example.com",
    "birthDate": "2000-05-15",
    "password": "EjemploNetScan-2026!",
    "confirmation": "EjemploNetScan-2026!",
    "termsAccepted": true
  }
  ```

- Espera `201 Created` para una cuenta nueva. Un `409` indica que ese correo ya está registrado.
- En Android, inicia sesión con la cuenta de prueba, actualiza Inicio, haz un escaneo y verifica que aparezca en **Historial**. Si la app muestra el resultado local junto con un error de sincronización, consulta el log de Vercel de ese intento.
- En los logs, «Se requiere SSL/TLS» apunta a la conexión y `42P01` apunta a una tabla ausente. Revisa que Vercel apunte a la misma base donde ejecutaste las migraciones.

### Recuperación de contraseña

La implementación autenticada que se probó emite el token para la cuenta de la sesión. El backend guarda su hash, le da diez minutos de vigencia y lo invalida al cambiar la contraseña. En esa versión, las seis pruebas de `test/perfil.test.js` pasaron con PostgreSQL local.

**Pendiente antes de publicar:** en la revisión actual de `master` (`92e39cf`), el código permite emitir el token sin comprobar una credencial cuando falta la cabecera de sesión. Conocer un correo registrado sería suficiente para tomar esa cuenta. Antes de desplegar esa revisión, restaura el requisito de una sesión válida de la misma cuenta o de un código de respaldo válido. La prueba que exige el código para solicitudes sin sesión sigue en el repositorio. El APK actual puede usar el flujo autenticado con su cabecera existente. El flujo **Olvidé mi contraseña** requiere una prueba de identidad que el APK actual pueda presentar o completar fuera de la app.

### Pruebas locales

`npm.cmd test` omite las pruebas de integración sin `TEST_DATABASE_URL`. Para ejecutarlas, usa una base separada cuyo nombre termine en `_test`, con el esquema y las migraciones aplicadas. En una ejecución histórica, seis pruebas de Wi‑Fi y canales fallaron. Hubo errores de restricción en `wifi_captures.current_connection` y diferencias en los conteos. Quedaron fuera de la corrección de recuperación.

Este documento registra la configuración del repositorio y los resultados observados durante el proyecto. La revisión del reporte se hizo sobre el código local y los logs compartidos. El despliegue activo en Vercel, la instancia de Render y el APK instalado requieren verificación en sus respectivos entornos.
