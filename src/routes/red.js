const express = require('express');

const router = express.Router();

// Dispositivos de ejemplo usados por el listado y los filtros de Postman.
const devices = [
  {
    name: 'MacBook Pro',
    ip: '192.168.1.12',
    mac: '8C:85:90:4A:12:EF',
    maker: 'Apple, Inc.',
    status: 'Conocido',
    connection: 'Activo',
  },
  {
    name: 'Pixel 8',
    ip: '192.168.1.18',
    mac: '30:FD:38:91:2B:04',
    maker: 'Google LLC',
    status: 'Conocido',
    connection: 'Activo',
  },
  {
    name: 'Smart TV Sala',
    ip: '192.168.1.24',
    mac: 'E8:4F:A7:10:77:C2',
    maker: 'Samsung',
    status: 'Conocido',
    connection: 'Activo',
  },
  {
    name: 'Dispositivo desconocido',
    ip: '192.168.1.31',
    mac: '4A:91:0C:77:B2:11',
    maker: 'No identificado',
    status: 'Desconocido',
    connection: 'Nuevo',
  },
];

// Saturación fija por canal para representar un análisis de prueba.
const channels = [34, 52, 73, 43, 58, 88, 64, 49, 35, 27, 18].map(
  (saturation, index) => ({
    channel: index + 1,
    saturation,
    level: saturation > 70 ? 'saturated' : saturation > 35 ? 'moderate' : 'free',
  }),
);

// Informa que hay un escaneo disponible, sin consultar la red.
router.get('/escaneo', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    status: 'ready',
    progress: 0,
    message: 'Listo para analizar la red.',
  });
});

// Devuelve un resultado estático de escaneo para probar el endpoint POST.
router.post('/escaneo', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    status: 'completed',
    progress: 100,
    result: {
      network: 'Casa_5G',
      security: 'WPA3',
      channel: 6,
      frequency: '5 GHz',
      signal: '-42 dBm',
      quality: 'Excelente',
      devicesFound: 12,
      risksFound: 0,
    },
    message: 'Resultado de escaneo simulado; no se consultó la red.',
  });
});

// Filtra los dispositivos de prueba por texto y estado.
router.get('/dispositivos', (req, res) => {
  const { q = '', estado } = req.query;
  const allowedStatuses = ['Conocido', 'Desconocido'];
  // Restringe el filtro a los dos estados admitidos.
  if (estado && !allowedStatuses.includes(estado)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_STATUS',
        message: 'El filtro estado debe ser Conocido o Desconocido.',
      },
    });
  }

  // Aplica ambos filtros antes de construir la respuesta.
  const normalizedQuery = String(q).trim().toLocaleLowerCase();
  const filteredDevices = devices.filter((device) => {
    const matchesStatus = !estado || device.status === estado;
    const matchesQuery =
      !normalizedQuery ||
      [device.name, device.ip, device.mac, device.maker].some((value) =>
        value.toLocaleLowerCase().includes(normalizedQuery),
      );
    return matchesStatus && matchesQuery;
  });

  return res.json({
    ok: true,
    demo: true,
    connectedCount: 12,
    returnedCount: filteredDevices.length,
    devices: filteredDevices,
  });
});

// Devuelve los detalles estáticos de la conexión actual.
router.get('/detalles', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    connection: {
      ssid: 'Casa_5G',
      bssid: 'A4:2B:8C:91:07:FE',
      frequency: '5 GHz',
      channel: 6,
      security: 'WPA3 Personal',
      signal: '-42 dBm',
      quality: 'Excelente',
      protected: true,
    },
    recommendation: {
      message: 'WPA3 ofrece el nivel de seguridad más avanzado para redes domésticas.',
    },
  });
});

// Devuelve saturación, recomendación y redes cercanas de ejemplo.
router.get('/canales', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    band: '2.4 GHz',
    currentChannel: 6,
    recommendedChannel: 11,
    interferenceReductionPercent: 78,
    nearbyNetworkCount: 14,
    channels,
    nearbyNetworks: [
      { name: 'Casa_5G', channel: 6, signal: '-42 dBm', security: 'Tu red' },
      { name: 'MOVISTAR_7A2', channel: 6, signal: '-58 dBm', security: 'WPA2' },
      { name: 'NETLIFE_HOGAR', channel: 4, signal: '-67 dBm', security: 'WPA2' },
    ],
  });
});

// Simula el análisis de canales sin inspeccionar redes reales.
router.post('/canales/analizar', (req, res) => {
  res.json({
    ok: true,
    demo: true,
    message: 'Análisis de canales simulado.',
    recommendedChannel: 11,
  });
});

module.exports = router;
