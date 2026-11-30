const express = require('express');

const router = express.Router();
// Agrupa en un solo router las operaciones relacionadas con la red.
const redRoutes = require('./routes/red');

// Registra las rutas disponibles por vista o funcionalidad.
const views = {
  alertas: require('./routes/alertas'),
  analisis: require('./routes/analisis'),
  'historial-escaneos': require('./routes/historial-escaneos'),
  'inicio-sesion': require('./routes/inicio-sesion'),
  inicio: require('./routes/inicio'),
  perfil: require('./routes/perfil'),
  'recuperar-contrasena': require('./routes/recuperar-contrasena'),
  red: redRoutes,
  registro: require('./routes/registro'),
};

// Publica el índice de rutas disponibles para facilitar las pruebas en Postman.
router.get('/', (req, res) => {
  res.json({
    ok: true,
    api: 'NetScan Backend',
    demo: true,
    views: Object.keys(views).map((view) => `/api/vistas/${view}`),
    note:
      'Cuentas, perfil, sesión activa y datos de red se guardan en PostgreSQL; tema y notificaciones se guardan en el dispositivo. Las alertas siguen siendo de demostración.',
  });
});

// Rechaza vistas no registradas antes de delegar la solicitud a su router.
router.use('/vistas', (req, res, next) => {
  const view = req.path.split('/').filter(Boolean)[0];
  if (!view || !views[view]) {
    return res.status(404).json({
      ok: false,
      error: {
        code: 'VIEW_NOT_FOUND',
        message: 'La vista solicitada no existe en la API de prueba.',
      },
    });
  }
  return next();
});

// Monta cada router bajo el prefijo común de la API.
for (const [view, route] of Object.entries(views)) {
  router.use(`/vistas/${view}`, route);
}

module.exports = router;
