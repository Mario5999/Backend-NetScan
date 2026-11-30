const express = require('express');
const net = require('node:net');
const requireAuth = require('../middleware/require-auth');
const {
  getDevices,
  getLatestWifiChannelCache,
  getLatestWifiMeasurementCache,
  saveDeviceScan,
  saveWifiChannelScan,
  saveWifiMeasurement,
} = require('../services/wifi-repository');

const router = express.Router();

router.use(requireAuth);

function isValidFrequency(frequencyMhz) {
  return (
    Number.isInteger(frequencyMhz) &&
    ((frequencyMhz >= 2400 && frequencyMhz <= 2500) ||
      (frequencyMhz >= 4900 && frequencyMhz <= 7125))
  );
}

function isValidBssid(bssid) {
  return (
    bssid === null ||
    (typeof bssid === 'string' &&
      /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(bssid) &&
      bssid.toUpperCase() !== '02:00:00:00:00:00')
  );
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateWifiMeasurement(body) {
  if (!isObject(body) || typeof body.connected !== 'boolean' || !isObject(body.localAnalysis)) {
    return false;
  }
  const { signalDbm, frequencyMhz } = body;
  const validSignal =
    signalDbm === undefined ||
    (Number.isInteger(signalDbm) && signalDbm >= -126 && signalDbm <= 0);
  const validFrequency =
    frequencyMhz === undefined || frequencyMhz === null || isValidFrequency(frequencyMhz);

  return (
    validSignal &&
    validFrequency &&
    body.localAnalysis.connected === body.connected &&
    (body.connected || (signalDbm === undefined && frequencyMhz === undefined))
  );
}

function validateChannelScan(body) {
  if (
    !isObject(body) ||
    typeof body.connected !== 'boolean' ||
    (body.currentFrequencyMhz !== null && !isValidFrequency(body.currentFrequencyMhz)) ||
    body.currentFrequencyMhz === undefined ||
    !isValidBssid(body.currentBssid) ||
    !Array.isArray(body.networks) ||
    body.networks.length > 256 ||
    !Number.isInteger(body.networkCount) ||
    body.networkCount !== body.networks.length ||
    !(body.currentConnection === null || isObject(body.currentConnection)) ||
    !isObject(body.localAnalysis) ||
    body.localAnalysis.connected !== body.connected ||
    !(body.channelAnalysis === null || isObject(body.channelAnalysis)) ||
    (!body.connected && (body.currentFrequencyMhz !== null || body.currentBssid !== null))
  ) {
    return false;
  }

  return body.networks.every(
    (network) =>
      isObject(network) &&
      (network.ssid === null ||
        (typeof network.ssid === 'string' && network.ssid.length <= 64)) &&
      isValidBssid(network.bssid) &&
      (network.security === null ||
        (typeof network.security === 'string' && network.security.length <= 80)) &&
      isValidFrequency(network.frequencyMhz) &&
      Number.isInteger(network.signalDbm) &&
      network.signalDbm >= -126 &&
      network.signalDbm <= 0 &&
      (network.channel === null || Number.isInteger(network.channel)) &&
      typeof network.band === 'string',
  );
}

router.get('/escaneo', async (req, res, next) => {
  try {
    return res.json(await getLatestWifiMeasurementCache(req.auth.userId));
  } catch (error) {
    return next(error);
  }
});

router.post('/escaneo', async (req, res, next) => {
  if (!validateWifiMeasurement(req.body)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_WIFI_MEASUREMENT',
        message: 'Envía la medición y el resultado local calculado por la app.',
      },
    });
  }

  try {
    return res.json(await saveWifiMeasurement(req.auth.userId, req.body));
  } catch (error) {
    return next(error);
  }
});

router.get('/dispositivos', async (req, res, next) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().toLocaleLowerCase() : '';
    return res.json(await getDevices(req.auth.userId, query));
  } catch (error) {
    return next(error);
  }
});

router.get('/detalles', async (req, res, next) => {
  try {
    return res.json(await getLatestWifiChannelCache(req.auth.userId));
  } catch (error) {
    return next(error);
  }
});

router.get('/canales', async (req, res, next) => {
  try {
    return res.json(await getLatestWifiChannelCache(req.auth.userId));
  } catch (error) {
    return next(error);
  }
});

router.post('/canales/analizar', async (req, res, next) => {
  if (!validateChannelScan(req.body)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_WIFI_CHANNEL_SCAN',
        message: 'Envía las mediciones y el análisis calculado por la app.',
      },
    });
  }

  try {
    const saved = await saveWifiChannelScan(req.auth.userId, req.body);
    return res.json({ ok: true, demo: false, status: 'saved', ...saved });
  } catch (error) {
    return next(error);
  }
});

function isValidDevice(device) {
  return (
    isObject(device) &&
    typeof device.ip === 'string' &&
    net.isIP(device.ip) !== 0 &&
    typeof device.name === 'string' &&
    device.name.length > 0 &&
    device.name.length <= 255 &&
    Array.isArray(device.ports) &&
    device.ports.length <= 128 &&
    device.ports.every((port) => Number.isInteger(port) && port >= 1 && port <= 65535) &&
    typeof device.isGateway === 'boolean'
  );
}

router.post('/dispositivos', async (req, res, next) => {
  const { devices } = req.body ?? {};
  if (!Array.isArray(devices) || devices.length > 1024 || !devices.every(isValidDevice)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_PAYLOAD',
        message: 'Cada dispositivo debe incluir ip, name, ports e isGateway válidos.',
      },
    });
  }

  try {
    return res.json(await saveDeviceScan(req.auth.userId, devices));
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
