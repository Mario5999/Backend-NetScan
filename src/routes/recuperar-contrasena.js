const express = require('express');
const {
  AccountStoreError,
  generatePasswordResetToken,
  requestPasswordReset,
  resetPassword,
  validatePasswordResetToken,
} = require('../services/account-store');

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 && emailPattern.test(email.trim());
}

function sendAccountError(error, res, next) {
  if (error instanceof AccountStoreError) {
    return res.status(error.status).json({
      ok: false,
      error: { code: error.code, message: error.message },
    });
  }
  return next(error);
}

router.post('/solicitar', async (req, res, next) => {
  const { email } = req.body || {};
  if (!isValidEmail(email)) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_EMAIL', message: 'Envía un correo electrónico válido.' },
    });
  }

  try {
    await requestPasswordReset(email);
    return res.status(200).json({
      ok: true,
      demo: false,
      registered: true,
      message: 'El correo pertenece a una cuenta registrada.',
    });
  } catch (error) {
    return sendAccountError(error, res, next);
  }
});

router.post('/generar', async (req, res, next) => {
  const { email } = req.body || {};
  if (!isValidEmail(email)) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_EMAIL', message: 'Envía un correo electrónico válido.' },
    });
  }
  if (process.env.NODE_ENV === 'production') {
    return res.status(503).json({
      ok: false,
      error: {
        code: 'RECOVERY_EMAIL_NOT_CONFIGURED',
        message: 'La recuperación requiere un servicio de correo configurado.',
      },
    });
  }

  try {
    const reset = await generatePasswordResetToken(email);
    return res.json({
      ok: true,
      demo: true,
      ...reset,
      message: 'Token temporal de desarrollo. No se envió por correo.',
    });
  } catch (error) {
    return sendAccountError(error, res, next);
  }
});

router.get('/validar/:token', async (req, res, next) => {
  try {
    const valid = await validatePasswordResetToken(req.params.token);
    if (!valid) {
      return res.status(400).json({
        ok: false,
        valid: false,
        error: { code: 'INVALID_RESET_TOKEN', message: 'El token no es válido o ya venció.' },
      });
    }
    return res.json({ ok: true, demo: false, valid: true });
  } catch (error) {
    return next(error);
  }
});

router.post('/cambiar', async (req, res, next) => {
  const { token, password, confirmation } = req.body || {};
  if (typeof password !== 'string' || password.length < 8 || password.length > 1024) {
    return res.status(400).json({
      ok: false,
      error: { code: 'WEAK_PASSWORD', message: 'La nueva contraseña debe tener entre 8 y 1024 caracteres.' },
    });
  }
  if (password !== confirmation) {
    return res.status(400).json({
      ok: false,
      error: { code: 'PASSWORD_MISMATCH', message: 'La confirmación no coincide.' },
    });
  }

  try {
    await resetPassword(token, password);
    return res.json({ ok: true, demo: false, updated: true, nextStep: 'inicio-sesion' });
  } catch (error) {
    return sendAccountError(error, res, next);
  }
});

module.exports = router;
