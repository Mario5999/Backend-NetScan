const express = require('express');
const requireAuth = require('../middleware/require-auth');
const { AccountStoreError, authenticate, closeSession } = require('../services/account-store');

const router = express.Router();

router.post('/', async (req, res, next) => {
  const { email, password } = req.body || {};
  const validEmail =
    typeof email === 'string' &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  if (
    !validEmail ||
    typeof password !== 'string' ||
    password.length === 0 ||
    password.length > 1024
  ) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Envía un correo válido y una contraseña.',
      },
    });
  }

  try {
    const session = await authenticate(email, password);
    return res.json({
      ok: true,
      demo: false,
      authenticated: true,
      ...session,
    });
  } catch (error) {
    if (error instanceof AccountStoreError) {
      return res.status(error.status).json({
        ok: false,
        error: { code: error.code, message: error.message },
      });
    }
    return next(error);
  }
});

router.post('/cerrar', requireAuth, async (req, res, next) => {
  try {
    await closeSession(req.auth.token);
    return res.json({ ok: true, demo: false, closed: true });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
