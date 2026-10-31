const express = require('express');

const router = express.Router();

// Devuelve el perfil y las preferencias de ejemplo, sin consultar almacenamiento.
router.get('/', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    profile: {
      firstName: 'Alex',
      lastName: 'Morgan',
      email: 'alex.morgan@email.com',
    },
    preferences: {
      darkMode: true,
      notifications: true,
    },
    security: {
      savedScans: 8,
    },
  });
});

// Valida cambios de preferencias y confirma la solicitud sin guardarla.
router.patch('/preferencias', (req, res) => {
  const { darkMode, notifications } = req.body || {};
  // Si se envía una preferencia, debe ser un booleano.
  if (
    (darkMode !== undefined && typeof darkMode !== 'boolean') ||
    (notifications !== undefined && typeof notifications !== 'boolean')
  ) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_PREFERENCES',
        message: 'darkMode y notifications deben ser valores booleanos.',
      },
    });
  }

  return res.json({
    ok: true,
    demo: true,
    saved: false,
    preferences: { darkMode, notifications },
    message: 'Preferencias recibidas; no se guardaron.',
  });
});

module.exports = router;
