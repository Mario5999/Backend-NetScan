const express = require('express');

const router = express.Router();

// Devuelve el puntaje de red y una lista fija de escaneos para pruebas.
router.get('/', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    savedScanCount: 8,
    networkScore: 94,
    scoreChangeThisMonth: 6,
    scans: [
      { date: 'Hoy, 10:42', channel: 6, devices: 12, status: 'Segura' },
      { date: '22 jun, 18:20', channel: 6, devices: 11, status: 'Segura' },
      { date: '18 jun, 09:15', channel: 11, devices: 10, status: 'Riesgo medio' },
      { date: '12 jun, 21:30', channel: 6, devices: 9, status: 'Segura' },
    ],
  });
});

module.exports = router;
