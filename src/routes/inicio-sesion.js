const express = require('express');

const router = express.Router();

// Valida el formato de las credenciales; no autentica ni crea una sesión real.
router.post('/', (req, res) => {
  const { email, password } = req.body || {};
  // Comprueba que el correo tenga un formato válido y que exista una contraseña.
  const validEmail =
    typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  if (!validEmail || typeof password !== 'string' || password.length === 0) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Envía un correo válido y una contraseña.',
      },
    });
  }

  // Indica que la solicitud pasó la validación, pero el login sigue simulado.
  return res.json({
    ok: true,
    demo: true,
    message: 'Solicitud recibida; la autenticación no está implementada.',
    authenticated: false,
  });
});

module.exports = router;
