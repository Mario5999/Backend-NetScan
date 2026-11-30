const express = require('express');
const requireAuth = require('../middleware/require-auth');
const {
  AccountStoreError,
  getProfile,
  updateProfile,
} = require('../services/account-store');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const account = await getProfile(req.auth.userId);
    return res.json({ ok: true, demo: false, ...account });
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

router.patch('/', async (req, res, next) => {
  const { name, photoUri } = req.body || {};
  const hasName = name !== undefined;
  const hasPhoto = photoUri !== undefined;

  if (!hasName && !hasPhoto) {
    return res.status(400).json({
      ok: false,
      error: { code: 'EMPTY_PROFILE_UPDATE', message: 'Envía un nombre o una referencia de foto para actualizar.' },
    });
  }
  if (hasName && (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 40)) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_NAME', message: 'El nombre debe contener entre 1 y 40 caracteres.' },
    });
  }
  if (
    hasPhoto && photoUri !== null &&
    (typeof photoUri !== 'string' || photoUri.trim().length === 0 || photoUri.length > 2048)
  ) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_PHOTO_REFERENCE',
        message: 'La referencia de la foto debe ser texto de hasta 2048 caracteres o null.',
      },
    });
  }

  try {
    const profile = await updateProfile(req.auth.userId, { name, photoUri });
    return res.json({ ok: true, demo: false, updated: true, profile });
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

router.post('/contrasena', (req, res) => {
  const { currentPassword, password, confirmation } = req.body || {};
  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    return res.status(400).json({
      ok: false,
      error: { code: 'CURRENT_PASSWORD_REQUIRED', message: 'Envía tu contraseña actual.' },
    });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      ok: false,
      error: { code: 'WEAK_PASSWORD', message: 'La nueva contraseña debe tener al menos 8 caracteres.' },
    });
  }
  if (password !== confirmation) {
    return res.status(400).json({
      ok: false,
      error: { code: 'PASSWORD_MISMATCH', message: 'La confirmación no coincide con la nueva contraseña.' },
    });
  }
  if (password === currentPassword) {
    return res.status(400).json({
      ok: false,
      error: { code: 'PASSWORD_UNCHANGED', message: 'La nueva contraseña debe ser diferente a la actual.' },
    });
  }
  return res.status(501).json({
    ok: false,
    error: { code: 'PASSWORD_CHANGE_NOT_IMPLEMENTED', message: 'El cambio de contraseña aún no está implementado.' },
  });
});

router.delete('/cuenta', (_req, res) => res.status(501).json({
  ok: false,
  error: { code: 'ACCOUNT_DELETION_NOT_IMPLEMENTED', message: 'La eliminación de cuentas aún no está implementada.' },
}));

module.exports = router;
