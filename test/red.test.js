const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../src/app');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/vistas/red`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

async function analyze(measurement) {
  const response = await fetch(`${baseUrl}/escaneo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(measurement),
  });
  return { response, body: await response.json() };
}

test('wifi analysis scores supplied signal and does not invent security details', async () => {
  const { response, body } = await analyze({
    connected: true,
    signalDbm: -56,
    frequencyMhz: 5180,
  });

  assert.equal(response.status, 200);
  assert.equal(body.result.signal.quality, 'good');
  assert.equal(body.result.band, '5 GHz');
  assert.equal(body.result.security.status, 'not_assessed');
  assert.deepEqual(body.result.recommendations, []);
});

test('wifi analysis allows unavailable phone measurements', async () => {
  const { response, body } = await analyze({ connected: true });

  assert.equal(response.status, 200);
  assert.equal(body.result.signal.quality, 'unavailable');
  assert.equal(body.result.band, null);
});

test('wifi analysis recommends moving closer when signal is weak', async () => {
  const { response, body } = await analyze({
    connected: true,
    signalDbm: -80,
    frequencyMhz: 5955,
  });

  assert.equal(response.status, 200);
  assert.equal(body.result.signal.quality, 'weak');
  assert.equal(body.result.band, '6 GHz');
  assert.equal(body.result.recommendations.length, 1);
});

test('wifi analysis rejects invalid measurements', async () => {
  const { response, body } = await analyze({
    connected: true,
    signalDbm: -127,
    frequencyMhz: 5180,
  });

  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'INVALID_WIFI_MEASUREMENT');
});

test('wifi analysis reports disconnected phones without claiming a scan', async () => {
  const { response, body } = await analyze({ connected: false });

  assert.equal(response.status, 200);
  assert.equal(body.status, 'disconnected');
  assert.equal(body.result.signal.quality, 'unavailable');
  assert.equal(body.result.security.status, 'not_assessed');
});
