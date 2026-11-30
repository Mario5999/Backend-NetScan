const express = require('express');
const { AccountStoreError, createAccount } = require('../services/account-store');

const router = express.Router();

function isValidBirthDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1) return false;
  const parsed = new Date(0);
  parsed.setUTCFullYear(year, month - 1, day);
  parsed.setUTCHours(0, 0, 0, 0);
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day &&
    parsed.getTime() <= todayUtc
  );
}

router.post('/', async (req, res, next) => {
  const { firstName, lastName, email, birthDate, password, confirmation, termsAccepted } =
    req.body || {};

  if (typeof firstName !== 'string' || !firstName.trim() || firstName.trim().length > 40) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_FIRST_NAME',
        message: 'El nombre es obligatorio y no debe superar 40 caracteres.',
      },
    });
  }
  if (typeof lastName !== 'string' || !lastName.trim() || lastName.trim().length > 80) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_LAST_NAME',
        message: 'Los apellidos son obligatorios y no deben superar 80 caracteres.',
      },
    });
  }
  if (
    typeof email !== 'string' ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_EMAIL', message: 'Envía un correo electrónico válido.' },
    });
  }
  if (!isValidBirthDate(birthDate)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_BIRTH_DATE',
        message: 'Selecciona una fecha válida y no futura en formato YYYY-MM-DD.',
      },
    });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      ok: false,
      error: { code: 'WEAK_PASSWORD', message: 'La contraseña debe tener al menos 8 caracteres.' },
    });
  }
  if (password.length > 1024) {
    return res.status(400).json({
      ok: false,
      error: { code: 'PASSWORD_TOO_LONG', message: 'La contraseña es demasiado larga.' },
    });
  }
  if (password !== confirmation) {
    return res.status(400).json({
      ok: false,
      error: { code: 'PASSWORD_MISMATCH', message: 'La confirmación no coincide.' },
    });
  }
  if (termsAccepted !== true) {
    return res.status(400).json({
      ok: false,
      error: { code: 'TERMS_NOT_ACCEPTED', message: 'Debes aceptar los términos y condiciones.' },
    });
  }

  try {
    const profile = await createAccount({
      firstName,
      lastName,
      email,
      birthDate,
      password,
      termsAccepted,
    });
    return res.status(201).json({
      ok: true,
      demo: false,
      created: true,
      profile,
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

module.exports = router;
