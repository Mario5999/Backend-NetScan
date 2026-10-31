const express = require('express');

const router = express.Router();

// Devuelve datos simulados para llenar el panel principal de la aplicación.
router.get('/', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    greeting: 'Buenos días, Alex',
    currentNetwork: {
      name: 'Casa_5G',
      connectionStatus: 'Conectada',
      signal: '-42 dBm',
      quality: 'Excelente',
      channel: 6,
      frequency: '5 GHz',
      security: 'WPA3',
    },
    networkHealth: {
      devicesConnected: 12,
      protection: 'Segura',
      risks: 0,
      score: 94,
      recommendedChannel: 11,
    },
  });
});

module.exports = router;
