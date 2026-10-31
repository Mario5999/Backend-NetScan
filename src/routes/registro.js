const express = require('express');

const router = express.Router();

// Valida los datos de registro sin crear ni almacenar una cuenta real.
router.post('/', (req, res) => {
  const { firstName, lastName, email, birthDate, password, confirmation, termsAccepted } =
    req.body || {};

  // Verifica que se proporcionen nombre y apellidos.
  if (typeof firstName !== 'string' || !firstName.trim()) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_FIRST_NAME', message: 'El nombre es obligatorio.' },
    });
  }
  if (typeof lastName !== 'string' || !lastName.trim()) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_LAST_NAME', message: 'Los apellidos son obligatorios.' },
    });
  }
  // Rechaza correos que no tengan el formato esperado.
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_EMAIL', message: 'Envía un correo electrónico válido.' },
    });
  }
  if (typeof birthDate !== 'string' || !birthDate.trim()) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_BIRTH_DATE', message: 'La fecha de nacimiento es obligatoria.' },
    });
  }
  // Aplica la longitud mínima y verifica que la confirmación coincida.
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      ok: false,
      error: { code: 'WEAK_PASSWORD', message: 'La contraseña debe tener al menos 8 caracteres.' },
    });
  }
  if (password !== confirmation) {
    return res.status(400).json({
      ok: false,
      error: { code: 'PASSWORD_MISMATCH', message: 'La confirmación no coincide.' },
    });
  }
  // El registro requiere aceptación explícita de los términos.
  if (termsAccepted !== true) {
    return res.status(400).json({
      ok: false,
      error: { code: 'TERMS_NOT_ACCEPTED', message: 'Debes aceptar los términos y condiciones.' },
    });
  }

  // Confirma que la información es válida; no persiste los datos recibidos.
  return res.status(201).json({
    ok: true,
    demo: true,
    created: false,
    message: 'Datos validados; la cuenta no se creó ni se guardó.',
  });
});

module.exports = router;
