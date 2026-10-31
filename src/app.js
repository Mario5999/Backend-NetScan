const express = require('express');
const routes = require('./index');

const app = express();

// Configura el servidor y limita el tamaño de los cuerpos JSON recibidos.
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use('/api', routes);

// Responde con un error consistente cuando no existe la ruta solicitada.
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `No existe la ruta ${req.method} ${req.originalUrl}.`,
    },
  });
});

// Convierte errores de formato JSON y errores inesperados en respuestas HTTP claras.
app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_JSON',
        message: 'El cuerpo de la solicitud debe contener JSON válido.',
      },
    });
  }

  console.error(error);
  return res.status(500).json({
    ok: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocurrió un error interno.',
    },
  });
});

// Permite importar la aplicación para pruebas sin iniciar el servidor automáticamente.
if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`Backend de prueba disponible en http://localhost:${port}`);
  });
}

module.exports = app;
