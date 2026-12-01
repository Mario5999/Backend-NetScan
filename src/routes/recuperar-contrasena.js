const express = require('express');
const requireAuth = require('../middleware/require-auth');
const {
  AccountStoreError,
  createRecoveryCode,
  generatePasswordResetToken,
  requestPasswordReset,
  resetPassword,
  validatePasswordResetToken,
} = require('../services/account-store');

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const recoveryCodePattern = /^[A-Za-z0-9_-]{43}$/;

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

router.post('/codigo', requireAuth, async (req, res, next) => {
  try {
    const recoveryCode = await createRecoveryCode(req.auth.userId, req.auth.token);
    return res.set('Cache-Control', 'no-store').status(201).json({ ok: true, recoveryCode });
  } catch (error) {
    return sendAccountError(error, res, next);
  }
});

router.post('/generar', (req, res, next) => {
  if (req.get('authorization') !== undefined) return requireAuth(req, res, next);
  return next();
}, async (req, res, next) => {
  const { email, recoveryCode } = req.body || {};
  if (!isValidEmail(email)) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_EMAIL', message: 'Envía un correo electrónico válido.' },
    });
  }
  if (!req.auth && (typeof recoveryCode !== 'string' || !recoveryCodePattern.test(recoveryCode))) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_RECOVERY_CODE',
        message: 'Ingresa tu código de recuperación.',
      },
    });
  }

  try {
    const reset = await generatePasswordResetToken(email, { recoveryCode, sessionToken: req.auth?.token });
    return res.set('Cache-Control', 'no-store').json({
      ok: true,
      demo: false,
      ...reset,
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
