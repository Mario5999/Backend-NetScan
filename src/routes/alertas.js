const express = require('express');

const router = express.Router();

// Datos fijos para probar las respuestas de alertas sin persistencia.
const alerts = [
  {
    id: 'alert-001',
    title: 'Posible dispositivo nuevo',
    description: 'Se detectó un equipo que no reconocemos.',
    date: 'Hoy · 10:42',
    severity: 'Riesgo medio',
    read: false,
  },
  {
    id: 'alert-002',
    title: 'Canal saturado',
    description: '3 redes cercanas comparten tu canal actual.',
    date: 'Ayer · 18:20',
    severity: 'Riesgo bajo',
    read: true,
  },
  {
    id: 'alert-003',
    title: 'Señal débil detectada',
    description: 'La señal cayó por debajo de -70 dBm.',
    date: '22 jun · 14:06',
    severity: 'Información',
    read: true,
  },
];

// Devuelve el estado de seguridad y las alertas simuladas.
router.get('/', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    networkStatus: 'Tu red está protegida',
    unreadCount: alerts.filter((alert) => !alert.read).length,
    alerts,
  });
});

// Simula marcar las alertas pendientes como leídas sin modificar los datos.
router.post('/leidas', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    updatedCount: alerts.filter((alert) => !alert.read).length,
    message: 'Acción simulada; las alertas no se guardan.',
  });
});

module.exports = router;
