const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (testDatabaseUrl) {
  const databaseName = decodeURIComponent(new URL(testDatabaseUrl).pathname.slice(1));
  if (!databaseName.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL debe apuntar a una base cuyo nombre termine en _test.');
  }
  process.env.DATABASE_URL = testDatabaseUrl;
}

const app = require('../src/app');
const database = testDatabaseUrl ? require('../src/db/pool') : null;

function databaseTest(name, callback) {
  return test(name, { skip: !testDatabaseUrl }, callback);
}

let server;
let baseUrl;
let viewsUrl;
let authToken;
let testUserId;

async function authorizedFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (authToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${authToken}`);
  return globalThis.fetch(url, { ...options, headers });
}

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/vistas/red`;
  viewsUrl = `http://127.0.0.1:${server.address().port}/api/vistas`;
  if (database) {
    const email = `netscan-red-${process.pid}-${Date.now()}@example.test`;
    const password = 'secure-password-123';
    await globalThis.fetch(`${viewsUrl}/registro`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName: 'Red', lastName: 'Test', email, birthDate: '1990-01-01',
        password, confirmation: password, termsAccepted: true,
      }),
    });
    const login = await globalThis.fetch(`${viewsUrl}/inicio-sesion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const loginBody = await login.json();
    if (!login.ok) throw new Error('No se pudo iniciar la sesión de prueba de red.');
    authToken = loginBody.token;
    const account = await database.query('SELECT id FROM users WHERE normalized_email = $1', [email]);
    testUserId = account.rows[0]?.id;
  }
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  if (database) {
    if (testUserId) await database.query('DELETE FROM users WHERE id = $1', [testUserId]);
    await database.closePool();
  }
});

async function analyze(measurement) {
  const localAnalysis = measurement.localAnalysis ?? {
    connected: measurement.connected,
    signal: { dbm: measurement.signalDbm ?? null, quality: 'client-calculated' },
    frequencyMhz: measurement.frequencyMhz ?? null,
    band: 'client-calculated',
    security: { status: 'not_assessed', message: 'resultado local' },
    recommendations: ['resultado generado en el teléfono'],
  };
  const response = await authorizedFetch(`${baseUrl}/escaneo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...measurement, localAnalysis }),
  });
  return { response, body: await response.json(), localAnalysis };
}

databaseTest('network routes require login and isolate devices and history per account', async () => {
  const anonymous = await globalThis.fetch(`${baseUrl}/dispositivos`);
  assert.equal(anonymous.status, 401);

  const firstSave = await authorizedFetch(`${baseUrl}/dispositivos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ devices: [{
      ip: '192.168.50.23', name: 'Equipo dueño', ports: [443], isGateway: false,
    }] }),
  });
  assert.equal(firstSave.status, 200);
  const firstDevices = await authorizedFetch(`${baseUrl}/dispositivos`);
  assert.equal((await firstDevices.json()).returnedCount, 1);

  const secondEmail = `netscan-other-${process.pid}-${Date.now()}@example.test`;
  const password = 'secure-password-456';
  await globalThis.fetch(`${viewsUrl}/registro`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      firstName: 'Otro', lastName: 'Usuario', email: secondEmail,
      birthDate: '1990-01-01', password, confirmation: password, termsAccepted: true,
    }),
  });
  const secondLogin = await globalThis.fetch(`${viewsUrl}/inicio-sesion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: secondEmail, password }),
  });
  const secondToken = (await secondLogin.json()).token;
  assert.ok(secondToken);

  try {
    const secondDevices = await authorizedFetch(`${baseUrl}/dispositivos`, {
      headers: { Authorization: `Bearer ${secondToken}` },
    });
    const devicesBody = await secondDevices.json();
    assert.equal(secondDevices.status, 200);
    assert.equal(devicesBody.returnedCount, 0);
    assert.deepEqual(devicesBody.devices, []);

    const secondHistory = await authorizedFetch(`${viewsUrl}/historial-escaneos`, {
      headers: { Authorization: `Bearer ${secondToken}` },
    });
    assert.equal((await secondHistory.json()).savedScanCount, 0);
  } finally {
    await database.query('DELETE FROM users WHERE normalized_email = $1', [secondEmail]);
  }
});

databaseTest('wifi measurement saves and returns the analysis supplied by the phone', async () => {
  const { response, body, localAnalysis } = await analyze({
    connected: true,
    signalDbm: -56,
    frequencyMhz: 5180,
  });

  assert.equal(response.status, 200);
  assert.deepEqual(body.localAnalysis, localAnalysis);
  const cachedResponse = await authorizedFetch(`${baseUrl}/escaneo`);
  const cachedBody = await cachedResponse.json();
  assert.deepEqual(cachedBody.localAnalysis, localAnalysis);
});

databaseTest('wifi analysis allows unavailable phone measurements', async () => {
  const { response, body, localAnalysis } = await analyze({ connected: true });

  assert.equal(response.status, 200);
  assert.deepEqual(body.localAnalysis, localAnalysis);
});

databaseTest('wifi measurement preserves the local recommendation without recalculating it', async () => {
  const { response, body, localAnalysis } = await analyze({
    connected: true,
    signalDbm: -80,
    frequencyMhz: 5955,
  });

  assert.equal(response.status, 200);
  assert.deepEqual(body.localAnalysis, localAnalysis);
});

databaseTest('wifi analysis rejects invalid measurements', async () => {
  const { response, body } = await analyze({
    connected: true,
    signalDbm: -127,
    frequencyMhz: 5180,
    localAnalysis: { connected: true },
  });

  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'INVALID_WIFI_MEASUREMENT');
});

databaseTest('wifi analysis reports disconnected phones without claiming a scan', async () => {
  const { response, body } = await analyze({ connected: false });

  assert.equal(response.status, 200);
  assert.equal(body.status, 'saved');
  assert.equal(body.localAnalysis.connected, false);
  assert.deepEqual(body.localAnalysis.recommendations, ['resultado generado en el teléfono']);
});

databaseTest('wifi channels starts empty until an Android scan is saved', async () => {
  const response = await authorizedFetch(`${baseUrl}/canales`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.status, 'empty');
  assert.equal(body.demo, false);
  assert.deepEqual(body.networks, []);
  assert.equal(body.channelAnalysis, null);

  const [homeResponse, historyResponse, detailsResponse] = await Promise.all([
    authorizedFetch(`${viewsUrl}/inicio`),
    authorizedFetch(`${viewsUrl}/historial-escaneos`),
    authorizedFetch(`${baseUrl}/detalles`),
  ]);
  const [home, history, details] = await Promise.all([
    homeResponse.json(),
    historyResponse.json(),
    detailsResponse.json(),
  ]);

  assert.equal(home.demo, false);
  assert.equal(home.savedAt, null);
  assert.equal(history.demo, false);
  assert.equal(history.savedScanCount, 0);
  assert.deepEqual(history.scans, []);
  assert.equal(details.demo, false);
  assert.equal(details.savedAt, null);
});

databaseTest('wifi channels stores and returns the analysis supplied by the phone', async () => {
  const scan = {
    connected: true,
    currentFrequencyMhz: 2412,
    currentBssid: 'AA:BB:CC:DD:EE:01',
    networks: [
      {
        ssid: 'Home',
        bssid: 'AA:BB:CC:DD:EE:01',
        security: 'WPA2 Personal',
        frequencyMhz: 2412,
        channel: 1,
        signalDbm: -48,
        band: '2.4 GHz',
      },
      {
        ssid: 'Neighbor-6',
        bssid: 'AA:BB:CC:DD:EE:06',
        security: 'WPA3 Personal',
        frequencyMhz: 2437,
        channel: 6,
        signalDbm: -64,
        band: '2.4 GHz',
      },
      {
        ssid: 'Neighbor-11',
        bssid: 'AA:BB:CC:DD:EE:11',
        security: 'Abierta',
        frequencyMhz: 2462,
        channel: 11,
        signalDbm: -78,
        band: '2.4 GHz',
      },
    ],
    currentConnection: {
      bssid: 'AA:BB:CC:DD:EE:01',
      frequencyMhz: 2412,
      band: '2.4 GHz',
      channel: 1,
    },
    networkCount: 3,
    channelAnalysis: {
      band: '2.4 GHz',
      currentChannel: 1,
      recommendedChannel: 1,
      channels: [
        { channel: 1, overlappingNetworkCount: 0 },
        { channel: 6, overlappingNetworkCount: 1 },
        { channel: 11, overlappingNetworkCount: 1 },
      ],
    },
    localAnalysis: {
      connected: true,
      signal: { dbm: -48, quality: 'excellent' },
      frequencyMhz: 2412,
      band: '2.4 GHz',
      security: { status: 'not_assessed', message: 'resultado local' },
      recommendations: [],
    },
  };
  const response = await authorizedFetch(`${baseUrl}/canales/analizar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scan),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.demo, false);
  assert.equal(body.networkCount, 3);
  assert.equal(body.networks[1].channel, 6);
  assert.equal(body.networks[2].band, '2.4 GHz');
  assert.equal(body.channelAnalysis.currentChannel, 1);
  assert.equal(body.channelAnalysis.recommendedChannel, 1);
  assert.deepEqual(
    body.channelAnalysis.channels.map((channel) => channel.overlappingNetworkCount),
    [0, 1, 1],
  );

  const cachedResponse = await authorizedFetch(`${baseUrl}/canales`);
  const cachedBody = await cachedResponse.json();
  const { rows: persistedRows } = await database.query(
    'SELECT network_count FROM wifi_captures WHERE id = $1',
    [body.id],
  );

  assert.equal(cachedBody.savedAt, body.savedAt);
  assert.deepEqual(cachedBody.networks, body.networks);
  assert.equal(persistedRows[0].network_count, 3);

  const [homeResponse, historyResponse, detailsResponse] = await Promise.all([
    authorizedFetch(`${viewsUrl}/inicio`),
    authorizedFetch(`${viewsUrl}/historial-escaneos`),
    authorizedFetch(`${baseUrl}/detalles`),
  ]);
  const [home, history, details] = await Promise.all([
    homeResponse.json(),
    historyResponse.json(),
    detailsResponse.json(),
  ]);

  assert.equal(home.savedAt, body.savedAt);
  assert.equal(home.networkCount, 3);
  assert.equal(home.channelAnalysis.recommendedChannel, 1);
  assert.equal(history.savedScanCount, 1);
  assert.equal(history.scans[0].networkCount, 3);
  assert.equal(history.scans[0].recommendedChannel, 1);
  assert.equal(details.networks[0].ssid, 'Home');

  const replacementResponse = await authorizedFetch(`${baseUrl}/canales/analizar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...scan, networks: scan.networks.slice(1), networkCount: 2 }),
  });
  const replacementBody = await replacementResponse.json();
  const { rows: replacedNetworks } = await database.query(
    'SELECT ssid, channel FROM wifi_networks WHERE capture_id = $1 ORDER BY position',
    [replacementBody.id],
  );

  assert.equal(replacementResponse.status, 200);
  assert.equal(replacementBody.networkCount, 2);
  assert.deepEqual(
    replacedNetworks.map((network) => ({ ssid: network.ssid, channel: network.channel })),
    replacementBody.networks.map((network) => ({ ssid: network.ssid, channel: network.channel })),
  );
});

databaseTest('wifi channels rejects invalid scan data instead of caching it', async () => {
  const response = await authorizedFetch(`${baseUrl}/canales/analizar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      connected: true,
      currentFrequencyMhz: 2412,
      currentBssid: 'not-a-bssid',
      networks: [],
    }),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'INVALID_WIFI_CHANNEL_SCAN');
});
