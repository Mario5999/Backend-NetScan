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
const accountEmail = `netscan-${process.pid}-${Date.now()}@example.test`;
let server;
let origin;
let token;

function databaseTest(name, callback) {
  return test(name, { skip: !testDatabaseUrl }, callback);
}

async function startServer() {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
}

async function stopServer() {
  if (!server) return;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  server = null;
}

async function request(pathname, method, body, authToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const response = await fetch(`${origin}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

before(startServer);

after(async () => {
  await stopServer();
  if (database && accountEmail) {
    await database.query('DELETE FROM users WHERE normalized_email = $1', [accountEmail]);
    await database.closePool();
  }
});

test('root health check confirms the backend is working', async () => {
  const response = await fetch(`${origin}/`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(response.headers.get('content-type') || '', /text\/html/);
  assert.match(html, /<title>NETSCAN/);
  assert.match(html, /Backend activo/);
  assert.doesNotMatch(html, /Consultar rutas de la API/);
});

databaseTest('password recovery requires a backup code and consumes the reset token', async () => {
  const email = `recovery-${accountEmail}`;
  const password = 'original-password-123';
  const path = '/api/vistas/recuperar-contrasena';
  try {
    const created = await request('/api/vistas/registro', 'POST', {
      firstName: 'Alex', lastName: 'Morgan', email, birthDate: '1990-01-01',
      password, confirmation: password, termsAccepted: true,
    });
    assert.equal(created.response.status, 201);
    const missingCode = await request(`${path}/generar`, 'POST', { email });
    assert.equal(missingCode.response.status, 400);
    const login = await request('/api/vistas/inicio-sesion', 'POST', { email, password });
    assert.equal(login.response.status, 200);
    const issued = await request(`${path}/codigo`, 'POST', undefined, login.body.token);
    assert.equal(issued.response.status, 201);
    const credentials = { email, recoveryCode: issued.body.recoveryCode };
    const generated = await request(`${path}/generar`, 'POST', credentials);
    assert.equal(generated.response.status, 200);
    const { token } = generated.body;
    const validation = await request(`${path}/validar/${token}`, 'GET');
    assert.equal(validation.body.valid, true);
    const change = { token, password: 'updated-password-123', confirmation: 'updated-password-123' };
    assert.equal((await request(`${path}/cambiar`, 'POST', change)).response.status, 200);
    assert.equal((await request(`${path}/cambiar`, 'POST', change)).response.status, 400);
    assert.equal((await request(`${path}/generar`, 'POST', credentials)).response.status, 400);
  } finally {
    await database.query('DELETE FROM users WHERE normalized_email = $1', [email]);
  }
});

databaseTest('a valid session can request a reset token only for its own account', async () => {
  const email = `session-recovery-${accountEmail}`;
  const password = 'original-password-123';
  const path = '/api/vistas/recuperar-contrasena';
  try {
    const created = await request('/api/vistas/registro', 'POST', {
      firstName: 'Alex', lastName: 'Morgan', email, birthDate: '1990-01-01',
      password, confirmation: password, termsAccepted: true,
    });
    assert.equal(created.response.status, 201);
    const login = await request('/api/vistas/inicio-sesion', 'POST', { email, password });
    assert.equal(login.response.status, 200);
    const session = login.body.token;
    assert.equal((await request(`${path}/generar`, 'POST', { email }, 'invalid')).response.status, 401);
    const mismatch = await request(`${path}/generar`, 'POST', { email: accountEmail }, session);
    assert.equal(mismatch.response.status, 403);
    assert.equal(mismatch.body.error.code, 'RECOVERY_SESSION_MISMATCH');
    const generated = await request(`${path}/generar`, 'POST', { email: email.toUpperCase() }, session);
    assert.equal(generated.response.status, 200);
    assert.equal(generated.body.expiresInSeconds, 600);
    const { token } = generated.body;
    const validation = await request(`${path}/validar/${token}`, 'GET');
    assert.equal(validation.body.valid, true);
    const change = { token, password: 'updated-password-123', confirmation: 'updated-password-123' };
    assert.equal((await request(`${path}/cambiar`, 'POST', change)).response.status, 200);
    assert.equal((await request(`${path}/cambiar`, 'POST', change)).response.status, 400);
    assert.equal((await request(`${path}/generar`, 'POST', { email }, session)).response.status, 401);
  } finally {
    await database.query('DELETE FROM users WHERE normalized_email = $1', [email]);
  }
});

databaseTest('registration stores a password hash and allows one active login session', async () => {
  const password = 'secure-password-123';
  const registration = {
    firstName: 'Alex', lastName: 'Morgan', email: accountEmail,
    birthDate: '1990-01-01', password, confirmation: password, termsAccepted: true,
  };
  const created = await request('/api/vistas/registro', 'POST', registration);
  assert.equal(created.response.status, 201);
  assert.equal(created.body.profile.email, accountEmail);

  const { rows } = await database.query(
    'SELECT id, password_salt, password_hash FROM users WHERE normalized_email = $1',
    [accountEmail],
  );
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].password_hash, password);
  assert.equal(rows[0].password_hash.length, 128);

  const duplicate = await request('/api/vistas/registro', 'POST', {
    ...registration, email: accountEmail.toUpperCase(),
  });
  assert.equal(duplicate.response.status, 409);

  const invalid = await request('/api/vistas/inicio-sesion', 'POST', {
    email: accountEmail, password: 'incorrect-password',
  });
  assert.equal(invalid.response.status, 401);

  const firstLogin = await request('/api/vistas/inicio-sesion', 'POST', {
    email: accountEmail, password,
  });
  assert.equal(firstLogin.response.status, 200);
  assert.ok(firstLogin.body.token);

  const secondLogin = await request('/api/vistas/inicio-sesion', 'POST', {
    email: accountEmail, password,
  });
  assert.equal(secondLogin.response.status, 200);
  assert.notEqual(secondLogin.body.token, firstLogin.body.token);
  token = secondLogin.body.token;

  const savedSession = await database.query(
    'SELECT session_token_hash, session_expires_at FROM users WHERE id = $1',
    [rows[0].id],
  );
  assert.equal(savedSession.rows[0].session_token_hash.length, 64);
  assert.notEqual(savedSession.rows[0].session_token_hash, token);
  assert.ok(savedSession.rows[0].session_expires_at);
  const oldSession = await request('/api/vistas/perfil', 'GET', undefined, firstLogin.body.token);
  assert.equal(oldSession.response.status, 401);
});

databaseTest('profile is protected and persists across restart', async () => {
  const unauthenticated = await request('/api/vistas/perfil', 'GET');
  assert.equal(unauthenticated.response.status, 401);

  const initial = await request('/api/vistas/perfil', 'GET', undefined, token);
  assert.equal(initial.response.status, 200);
  assert.equal(initial.body.profile.name, 'Alex Morgan');

  const updated = await request('/api/vistas/perfil', 'PATCH', {
    name: 'Alex NetScan', photoUri: 'file:///profile-photo.jpg',
  }, token);
  assert.equal(updated.body.profile.name, 'Alex NetScan');

  await stopServer();
  await startServer();
  const persisted = await request('/api/vistas/perfil', 'GET', undefined, token);
  assert.equal(persisted.body.profile.name, 'Alex NetScan');
});

databaseTest('logout revokes its session token', async () => {
  const logout = await request('/api/vistas/inicio-sesion/cerrar', 'POST', {}, token);
  assert.equal(logout.response.status, 200);
  const afterLogout = await request('/api/vistas/perfil', 'GET', undefined, token);
  assert.equal(afterLogout.response.status, 401);
});
