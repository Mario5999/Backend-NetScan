const { getAuthenticatedUser } = require('../services/account-store');

async function requireAuth(req, res, next) {
  try {
    const authorization = req.get('authorization') || '';
    const match = /^Bearer\s+([A-Za-z0-9_-]+)$/i.exec(authorization);
    const user = match ? await getAuthenticatedUser(match[1]) : null;

    if (!user) {
      return res.status(401).json({
        ok: false,
        error: {
          code: 'AUTH_REQUIRED',
          message: 'Inicia sesión para acceder a esta información.',
        },
      });
    }

    req.auth = { userId: user.id, token: match[1] };
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = requireAuth;
