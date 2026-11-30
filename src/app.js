const express = require('express');
const cors = require('cors');
const routes = require('./index');

const app = express();

// Configura el servidor y limita el tamaño de los cuerpos JSON recibidos.
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(cors({ origin: true, methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'] }));
app.use('/api', routes);
app.get('/', (_req, res) => {
  res.status(200).type('html').send(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>NETSCAN · Backend</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #041321; color: #e8f5ff; }
    * { box-sizing: border-box; }
    body { min-height: 100vh; margin: 0; display: grid; place-items: center; padding: 28px 18px; background: radial-gradient(ellipse at 50% 0%, rgba(0, 152, 255, .17), transparent 48%), #041321; }
    main { width: min(100%, 680px); padding: clamp(24px, 6vw, 48px); border: 1px solid rgba(91, 190, 255, .2); border-radius: 28px; background: linear-gradient(145deg, rgba(10, 37, 59, .98), rgba(5, 23, 39, .98)); box-shadow: 0 28px 90px rgba(0, 0, 0, .36); }
    .eyebrow { display: flex; align-items: center; gap: 10px; color: #58c9ff; font-size: 11px; font-weight: 800; letter-spacing: .2em; }
    .eyebrow::before { width: 22px; height: 2px; background: #36b9ff; content: ""; }
    h1 { margin: 22px 0 8px; color: #62caff; font-size: clamp(42px, 10vw, 68px); line-height: 1; letter-spacing: -.055em; }
    .subtitle { margin: 0; color: #a9bfd1; font-size: 15px; }
    .status { display: inline-flex; align-items: center; gap: 10px; margin-top: 32px; padding: 11px 15px; border: 1px solid rgba(73, 222, 167, .25); border-radius: 999px; background: rgba(37, 190, 139, .09); color: #78edc0; font-size: 14px; font-weight: 750; }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: #4de0a8; box-shadow: 0 0 14px rgba(77, 224, 168, .7); }
    .details { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 28px; }
    .detail { padding: 16px; border: 1px solid rgba(132, 177, 207, .13); border-radius: 16px; background: rgba(4, 19, 33, .62); }
    .detail span { display: block; margin-bottom: 7px; color: #89a4b9; font-size: 11px; }
    .detail strong { color: #e7f5ff; font-size: 14px; }
    a { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 18px; padding: 15px 17px; border-radius: 14px; background: linear-gradient(100deg, #12a9f4, #287bfa); color: #031321; font-size: 14px; font-weight: 800; text-decoration: none; transition: filter .15s ease, transform .15s ease; }
    a:hover { filter: brightness(1.1); transform: translateY(-1px); }
    .note { margin: 22px 0 0; color: #89a4b9; font-size: 12px; line-height: 1.7; }
    footer { position: fixed; bottom: 16px; color: #5e7890; font-size: 10px; font-weight: 700; letter-spacing: .16em; text-align: center; }
    @media (max-width: 460px) { .details { grid-template-columns: 1fr; } footer { position: static; margin-top: 22px; } }
  </style>
</head>
<body>
  <main>
    <div class="eyebrow">ESTADO DEL SERVICIO</div>
    <h1>NETSCAN</h1>
    <p class="subtitle">Panel de estado del backend</p>
    <div class="status"><span class="dot" aria-hidden="true"></span>Backend activo</div>
    <p class="subtitle">El servidor está respondiendo y listo para recibir solicitudes.</p>
    <div class="details">
      <div class="detail"><span>Servicio</span><strong>API REST</strong></div>
      <div class="detail"><span>Estado HTTP</span><strong>200 · Correcto</strong></div>
    </div>

    <p class="note">Esta página confirma que el servidor HTTP está activo..</p>
  </main>
  <footer>NETSCAN · ANÁLISIS DE RED</footer>
</body>
</html>`);
});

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
  const port = Number(process.env.PORT) || 3100;
  app.listen(port, (error) => {
    if (error) {
      console.error(`No se pudo iniciar el backend en el puerto ${port}: ${error.message}`);
      process.exitCode = 1;
      return;
    }

    console.log('Backend funcionando en http://localhost:' + port);
  });
}

module.exports = app;
