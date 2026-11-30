// login_test_user.js – script para iniciar sesión y obtener token
// Ejecutar con: node scripts/login_test_user.js
// Requiere que el servidor esté escuchando en http://localhost:3100

const http = require('http');
const data = JSON.stringify({
  email: 'juan.perez@example.com',
  password: 'Password123!'
});

const options = {
  hostname: 'localhost',
  port: 3100,
  path: '/api/vistas/inicio-sesion',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data)
  }
};

const req = http.request(options, (res) => {
  let body = '';
  res.on('data', (chunk) => (body += chunk));
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    try {
      const json = JSON.parse(body);
      console.log('Response JSON:', JSON.stringify(json, null, 2));
      if (json.ok && json.token) {
        // Guardar token en archivo para pruebas posteriores
        const fs = require('fs');
        fs.writeFileSync('scripts/token.txt', json.token, 'utf8');
        console.log('Token saved to scripts/token.txt');
      }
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

