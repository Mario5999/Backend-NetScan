const {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} = require('node:crypto');
const { promisify } = require('node:util');
const { query, withTransaction } = require('../db/pool');

const scryptAsync = promisify(scrypt);
const sessionLifetimeMs = 24 * 60 * 60 * 1000;
const passwordResetLifetimeMs = 10 * 60 * 1000;
const dummySalt = 'netscan-login-dummy-salt';
const dummyHash = Buffer.alloc(64);

class AccountStoreError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    displayName: row.display_name,
    photoUri: row.photo_uri,
    passwordSalt: row.password_salt,
    passwordHash: row.password_hash,
  };
}

function getPublicProfile(user) {
  return {
    name: user.displayName || `${user.firstName} ${user.lastName}`,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    photoUri: user.photoUri,
  };
}

async function hashPassword(password, salt) {
  return scryptAsync(password, salt, 64);
}

async function createAccount({ firstName, lastName, email, birthDate, password, termsAccepted }) {
  const salt = randomBytes(16).toString('hex');
  const passwordHash = (await hashPassword(password, salt)).toString('hex');
  const user = {
    id: randomUUID(),
    email: email.trim(),
    normalizedEmail: normalizeEmail(email),
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    birthDate: birthDate.trim(),
    passwordSalt: salt,
    passwordHash,
    termsAcceptedAt: termsAccepted ? new Date() : null,
  };

  try {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO users
          (id, email, normalized_email, first_name, last_name, birth_date,
           password_salt, password_hash, terms_accepted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [user.id, user.email, user.normalizedEmail, user.firstName, user.lastName,
          user.birthDate, salt, passwordHash, user.termsAcceptedAt],
      );
    });
  } catch (error) {
    if (error.code === '23505') {
      throw new AccountStoreError(409, 'EMAIL_ALREADY_REGISTERED', 'Este correo ya tiene una cuenta.');
    }
    throw error;
  }

  return getPublicProfile({ ...user, displayName: null, photoUri: null });
}

async function authenticate(email, password) {
  const { rows } = await query(
    `SELECT id, email, first_name, last_name, display_name, photo_uri,
            password_salt, password_hash
     FROM users WHERE normalized_email = $1`,
    [normalizeEmail(email)],
  );
  const candidate = rows[0];
  const expectedHash = candidate ? Buffer.from(candidate.password_hash, 'hex') : dummyHash;
  const derivedHash = await hashPassword(password, candidate?.password_salt || dummySalt);
  const passwordMatches = expectedHash.length === derivedHash.length &&
    timingSafeEqual(expectedHash, derivedHash);
  if (!candidate || !passwordMatches) {
    throw new AccountStoreError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.');
  }

  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + sessionLifetimeMs);
  await query(
    `UPDATE users
     SET session_token_hash = $2, session_expires_at = $3, updated_at = NOW()
     WHERE id = $1`,
    [candidate.id, tokenHash, expiresAt],
  );

  return {
    token,
    expiresAt: expiresAt.toISOString(),
    profile: getPublicProfile(mapUser(candidate)),
  };
}

async function getAuthenticatedUser(token) {
  if (typeof token !== 'string' || token.length === 0) return null;
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { rows } = await query(
    `SELECT * FROM users
     WHERE session_token_hash = $1 AND session_expires_at > NOW()`,
    [tokenHash],
  );
  return mapUser(rows[0]);
}

async function getProfile(userId) {
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [userId]);
  if (!rows[0]) throw new AccountStoreError(404, 'ACCOUNT_NOT_FOUND', 'No se encontró la cuenta.');
  return { profile: getPublicProfile(mapUser(rows[0])) };
}

async function updateProfile(userId, { name, photoUri }) {
  const { rows } = await query(
    `UPDATE users SET
       display_name = CASE WHEN $2::BOOLEAN THEN $3 ELSE display_name END,
       photo_uri = CASE WHEN $4::BOOLEAN THEN $5 ELSE photo_uri END,
       updated_at = NOW()
     WHERE id = $1
     RETURNING id, email, first_name, last_name, display_name, photo_uri`,
    [userId, name !== undefined, name?.trim() ?? null, photoUri !== undefined, photoUri ?? null],
  );
  if (!rows[0]) throw new AccountStoreError(404, 'ACCOUNT_NOT_FOUND', 'No se encontró la cuenta.');
  return getPublicProfile({
    id: rows[0].id, email: rows[0].email, firstName: rows[0].first_name,
    lastName: rows[0].last_name, displayName: rows[0].display_name, photoUri: rows[0].photo_uri,
  });
}

async function closeSession(token) {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const result = await query(
    `UPDATE users
     SET session_token_hash = NULL, session_expires_at = NULL, updated_at = NOW()
     WHERE session_token_hash = $1`,
    [tokenHash],
  );
  return result.rowCount > 0;
}

async function requestPasswordReset(email) {
  const { rows } = await query(
    'SELECT id FROM users WHERE normalized_email = $1',
    [normalizeEmail(email)],
  );
  if (!rows[0]) {
    throw new AccountStoreError(
      404,
      'ACCOUNT_NOT_FOUND',
      'No existe una cuenta registrada con ese correo.',
    );
  }
  return true;
}

async function createRecoveryCode(userId, sessionToken) {
  const code = randomBytes(32).toString('base64url');
  const codeHash = createHash('sha256').update(code).digest('hex');
  const sessionHash = createHash('sha256').update(sessionToken).digest('hex');
  const result = await query(
    `UPDATE users
     SET recovery_code_hash = $3, reset_token = NULL, reset_token_expires_at = NULL,
         updated_at = NOW()
     WHERE id = $1 AND session_token_hash = $2 AND session_expires_at > NOW()`,
    [userId, sessionHash, codeHash],
  );
  if (!result.rowCount) {
    throw new AccountStoreError(401, 'AUTH_REQUIRED', 'Inicia sesión para generar un código.');
  }
  return code;
}

async function generatePasswordResetToken(email, { recoveryCode, sessionToken }) {
  const normalizedEmail = normalizeEmail(email);
  const credentialHash = createHash('sha256').update(sessionToken ?? recoveryCode).digest('hex');
  const credentialCondition = sessionToken
    ? 'session_token_hash = $4 AND session_expires_at > NOW()'
    : 'recovery_code_hash = $4';
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + passwordResetLifetimeMs);
  const { rows } = await query(
    `UPDATE users
     SET reset_token = $2, reset_token_expires_at = $3, updated_at = NOW()
     WHERE normalized_email = $1 AND ${credentialCondition}
     RETURNING id`,
    [normalizedEmail, tokenHash, expiresAt, credentialHash],
  );
  if (!rows[0]) {
    if (sessionToken) {
      throw new AccountStoreError(403, 'RECOVERY_SESSION_MISMATCH', 'Usa una sesión vigente de la cuenta solicitada.');
    }
    throw new AccountStoreError(
      400,
      'INVALID_RECOVERY_CODE',
      'El correo o el código de recuperación no es válido.',
    );
  }
  return { token, expiresAt: expiresAt.toISOString(), expiresInSeconds: 600 };
}

async function validatePasswordResetToken(token) {
  if (typeof token !== 'string' || token.length === 0) return false;
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { rows } = await query(
    `SELECT 1 FROM users
     WHERE reset_token = $1 AND reset_token_expires_at > NOW()`,
    [tokenHash],
  );
  return rows.length > 0;
}

async function resetPassword(token, password) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new AccountStoreError(400, 'INVALID_RESET_TOKEN', 'El token no es válido o ya venció.');
  }
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const salt = randomBytes(16).toString('hex');
  const passwordHash = (await hashPassword(password, salt)).toString('hex');
  const { rows } = await query(
    `UPDATE users
     SET password_salt = $2,
         password_hash = $3,
         reset_token = NULL,
         reset_token_expires_at = NULL,
         recovery_code_hash = NULL,
         session_token_hash = NULL,
         session_expires_at = NULL,
         updated_at = NOW()
     WHERE reset_token = $1 AND reset_token_expires_at > NOW()
     RETURNING id`,
    [tokenHash, salt, passwordHash],
  );
  if (!rows[0]) {
    throw new AccountStoreError(400, 'INVALID_RESET_TOKEN', 'El token no es válido o ya venció.');
  }
  return true;
}

module.exports = {
  AccountStoreError,
  authenticate,
  closeSession,
  createAccount,
  createRecoveryCode,
  generatePasswordResetToken,
  getAuthenticatedUser,
  getProfile,
  requestPasswordReset,
  resetPassword,
  validatePasswordResetToken,
  updateProfile,
};
