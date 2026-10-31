const express = require('express');

const router = express.Router();
const demoToken = 'DEMO-TOKEN-NO-VALIDO';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Comprueba que el correo recibido tenga el formato esperado.
function isValidEmail(email) {
  return typeof email === 'string' && emailPattern.test(email.trim());
}

// Acepta únicamente el token fijo usado en las pruebas; no representa un token real.
function isValidDemoToken(token) {
  return token === demoToken;
}

// Simula la solicitud de recuperación y devuelve el token fijo para probar el flujo.
router.post('/solicitar', (req, res) => {
  const { email } = req.body || {};
  if (!isValidEmail(email)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_EMAIL',
        message: 'Envía un correo electrónico válido.',
      },
    });
  }

  return res.status(202).json({
    ok: true,
    demo: true,
    message: 'Solicitud recibida; no se envió ningún correo.',
    token: demoToken,
    expiresInSeconds: 600,
    next: '/api/vistas/recuperar-contrasena/validar/DEMO-TOKEN-NO-VALIDO',
  });
});

// Verifica el token de demostración sin consultar expiración ni almacenamiento.
router.get('/validar/:token', (req, res) => {
  if (!isValidDemoToken(req.params.token)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_DEMO_TOKEN',
        message: 'El token de demostración no es válido.',
      },
    });
  }

  return res.json({
    ok: true,
    demo: true,
    valid: true,
    expiresInSeconds: 600,
    message: 'Token de prueba válido; no hay expiración real.',
  });
});

// Valida el token y la nueva contraseña, pero no actualiza ninguna cuenta.
router.post('/cambiar', (req, res) => {
  const { token, password, confirmation } = req.body || {};
  // Solo continúa con el token que devuelve el endpoint de solicitud.
  if (!isValidDemoToken(token)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_DEMO_TOKEN',
        message: 'Utiliza el token devuelto por el endpoint de solicitud.',
      },
    });
  }
  // Exige la longitud mínima antes de comparar ambas contraseñas.
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'WEAK_PASSWORD',
        message: 'La contraseña debe tener al menos 8 caracteres.',
      },
    });
  }
  if (password !== confirmation) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'PASSWORD_MISMATCH',
        message: 'La confirmación no coincide con la contraseña.',
      },
    });
  }

  return res.json({
    ok: true,
    demo: true,
    updated: false,
    message: 'Validación completada; la contraseña no se guardó.',
    nextStep: 'inicio-sesion',
  });
});

module.exports = router;
