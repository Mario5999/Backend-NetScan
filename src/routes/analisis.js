const express = require('express');
const net = require('node:net');
const requireAuth = require('../middleware/require-auth');
const { saveNetworkAnalysis } = require('../services/wifi-repository');

const router = express.Router();
router.use(requireAuth);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isIsoDate(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isValidFrequency(value) {
  return Number.isInteger(value) && value >= 2400 && value <= 7125;
}

function isValidBssid(value) {
  return (
    value === null ||
    (typeof value === 'string' &&
      /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(value) &&
      value.toUpperCase() !== '02:00:00:00:00:00')
  );
}

function isValidNetwork(network) {
  return (
    isObject(network) &&
    (network.ssid === null || (typeof network.ssid === 'string' && network.ssid.length <= 64)) &&
    isValidBssid(network.bssid) &&
    (network.security === null ||
      (typeof network.security === 'string' && network.security.length <= 80)) &&
    isValidFrequency(network.frequencyMhz) &&
    Number.isInteger(network.signalDbm) &&
    network.signalDbm >= -126 &&
    network.signalDbm <= 0 &&
    (network.channel === null ||
      (Number.isInteger(network.channel) && network.channel >= 1 && network.channel <= 233)) &&
    typeof network.band === 'string'
  );
}

function isValidWifiCapture(capture) {
  if (
    !isObject(capture) ||
    !['android-wifi-scan', 'android-wifi-measurement'].includes(capture.source) ||
    typeof capture.connected !== 'boolean' ||
    !Number.isInteger(capture.networkCount) ||
    capture.networkCount < 0 ||
    !Array.isArray(capture.networks) ||
    capture.networkCount !== capture.networks.length ||
    capture.networks.length > 256 ||
    !(capture.currentConnection === null || isObject(capture.currentConnection)) ||
    !isObject(capture.measurement) ||
    !isObject(capture.localAnalysis) ||
    capture.measurement.connected !== capture.connected ||
    capture.localAnalysis.connected !== capture.connected ||
    !(capture.channelAnalysis === null || isObject(capture.channelAnalysis))
  ) {
    return false;
  }

  if (capture.source === 'android-wifi-measurement' && capture.networks.length > 0) {
    return false;
  }

  const connection = capture.currentConnection;
  if (
    connection &&
    ((connection.frequencyMhz !== null && !isValidFrequency(connection.frequencyMhz)) ||
      !isValidBssid(connection.bssid ?? null))
  ) {
    return false;
  }

  const signalDbm = capture.measurement.signalDbm;
  const frequencyMhz = capture.measurement.frequencyMhz;
  if (
    (signalDbm !== undefined &&
      (!Number.isInteger(signalDbm) || signalDbm < -126 || signalDbm > 0)) ||
    (frequencyMhz !== undefined && frequencyMhz !== null && !isValidFrequency(frequencyMhz))
  ) {
    return false;
  }

  return capture.networks.every(isValidNetwork);
}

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

function validateAnalysis(body) {
  if (
    !isObject(body) ||
    !isIsoDate(body.startedAt) ||
    !isIsoDate(body.completedAt) ||
    Date.parse(body.completedAt) < Date.parse(body.startedAt) ||
    !['completed', 'partial', 'failed'].includes(body.status) ||
    !['completed', 'partial', 'failed'].includes(body.wifiStatus) ||
    !isValidWifiCapture(body.wifiCapture) ||
    !isObject(body.deviceScan) ||
    !['completed', 'partial', 'failed'].includes(body.deviceScan.status) ||
    !Array.isArray(body.deviceScan.devices) ||
    body.deviceScan.devices.length > 1024 ||
    !body.deviceScan.devices.every(isValidDevice) ||
    !(body.errors === undefined ||
      (isObject(body.errors) &&
        Object.values(body.errors).every(
          (message) => message === null || (typeof message === 'string' && message.length <= 500),
        )))
  ) {
    return false;
  }

  return true;
}

router.post('/', async (req, res, next) => {
  if (!validateAnalysis(req.body)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_NETWORK_ANALYSIS',
        message: 'El análisis debe incluir capturas WiFi, canales y dispositivos válidos.',
      },
    });
  }

  try {
    return res.status(201).json(await saveNetworkAnalysis(req.auth.userId, req.body));
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
