const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../src/app');

let server;
let baseUrl;
let rootUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  baseUrl = `${origin}/api/vistas/perfil`;
  rootUrl = `${origin}/`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

async function request(path, method, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

test('root health check confirms the backend is working', async () => {
  const response = await fetch(rootUrl);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '¡Backend funcionando correctamente!');
});

test('profile update validates the name and does not claim to save it', async () => {
  const invalid = await request('', 'PATCH', { name: ' ' });
  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.body.error.code, 'INVALID_NAME');

  const valid = await request('', 'PATCH', { name: 'Alex Morgan' });
  assert.equal(valid.response.status, 501);
  assert.equal(valid.body.error.code, 'PROFILE_STORAGE_REQUIRED');
});

test('password change validates fields and reports missing storage', async () => {
  const mismatch = await request('/contrasena', 'POST', {
    currentPassword: 'current123',
    password: 'newPassword123',
    confirmation: 'different123',
  });
  assert.equal(mismatch.response.status, 400);
  assert.equal(mismatch.body.error.code, 'PASSWORD_MISMATCH');

  const valid = await request('/contrasena', 'POST', {
    currentPassword: 'current123',
    password: 'newPassword123',
    confirmation: 'newPassword123',
  });
  assert.equal(valid.response.status, 501);
  assert.equal(valid.body.error.code, 'PASSWORD_STORAGE_REQUIRED');
});

test('account deletion explicitly reports that no deletion occurred', async () => {
  const result = await request('/cuenta', 'DELETE');
  assert.equal(result.response.status, 501);
  assert.equal(result.body.error.code, 'ACCOUNT_STORAGE_REQUIRED');
});
