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

// Valida cambios de nombre y foto; aplicar los cambios requiere almacenamiento.
router.patch('/', (req, res) => {
  const { name, photoUri } = req.body || {};
  const hasName = name !== undefined;
  const hasPhoto = photoUri !== undefined;

  if (!hasName && !hasPhoto) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'EMPTY_PROFILE_UPDATE',
        message: 'Envía un nombre o una referencia de foto para actualizar.',
      },
    });
  }

  if (
    hasName &&
    (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 40)
  ) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_NAME',
        message: 'El nombre debe contener entre 1 y 40 caracteres.',
      },
    });
  }

  if (
    hasPhoto &&
    photoUri !== null &&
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

  return res.status(501).json({
    ok: false,
    demo: true,
    error: {
      code: 'PROFILE_STORAGE_REQUIRED',
      message: 'Los datos del perfil se validaron, pero no se guardaron porque no hay almacenamiento.',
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

// Requiere credenciales actuales; verificar y actualizar la contraseña requiere almacenamiento.
router.post('/contrasena', (req, res) => {
  const { currentPassword, password, confirmation } = req.body || {};

  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'CURRENT_PASSWORD_REQUIRED',
        message: 'Envía tu contraseña actual.',
      },
    });
  }

  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'WEAK_PASSWORD',
        message: 'La nueva contraseña debe tener al menos 8 caracteres.',
      },
    });
  }

  if (password !== confirmation) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'PASSWORD_MISMATCH',
        message: 'La confirmación no coincide con la nueva contraseña.',
      },
    });
  }

  if (password === currentPassword) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'PASSWORD_UNCHANGED',
        message: 'La nueva contraseña debe ser diferente a la actual.',
      },
    });
  }

  return res.status(501).json({
    ok: false,
    demo: true,
    error: {
      code: 'PASSWORD_STORAGE_REQUIRED',
      message: 'La solicitud se validó, pero la contraseña no se cambió porque no hay almacenamiento ni sesión real.',
    },
  });
});

// No confirma una eliminación que el backend no puede persistir.
router.delete('/cuenta', (req, res) => {
  return res.status(501).json({
    ok: false,
    demo: true,
    error: {
      code: 'ACCOUNT_STORAGE_REQUIRED',
      message: 'La cuenta no se eliminó porque no hay almacenamiento ni sesión real.',
    },
  });
});

module.exports = router;
