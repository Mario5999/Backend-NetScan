// register_test_user.js – script simple para crear un usuario de prueba en el backend NetScan
// Ejecutar con: node scripts/register_test_user.js
// Requiere que el servidor esté escuchando en http://localhost:3100

const http = require('http');
const data = JSON.stringify({
  firstName: 'Juan',
  lastName: 'Perez',
  email: 'juan.perez@example.com',
  birthDate: '1990-01-01',
  password: 'Password123!',
  confirmation: 'Password123!',
  termsAccepted: true,
});

const options = {
  hostname: 'localhost',
  port: 3100,
  path: '/api/vistas/registro',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data),
  },
};

const req = http.request(options, (res) => {
  let body = '';
  res.on('data', (chunk) => (body += chunk));
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    try {
      const json = JSON.parse(body);
      console.log('Response JSON:', JSON.stringify(json, null, 2));
    } catch (e) {
      console.log('Raw response:', body);
    }
  });
});

req.on('error', (e) => {
  console.error('Request error:', e.message);
});

req.write(data);
req.end();

