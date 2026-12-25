import crypto from 'crypto';

// Simple in-memory session tokens derived from .env INSPECTOR_PASSWORD
const activeTokens = new Map();
const TOKEN_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

export function createInspectorToken() {
  const token = crypto.randomBytes(24).toString('hex');
  activeTokens.set(token, Date.now() + TOKEN_TTL_MS);
  return token;
}

export function revokeInspectorToken(token) {
  if (token) activeTokens.delete(token);
}

export function requireInspector(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const directPwd = req.headers['x-inspector-password'];
  const expected = process.env.INSPECTOR_PASSWORD || 'medicheck-demo-2026';

  if (directPwd && timingSafeMatch(String(directPwd), expected)) {
    return next();
  }

  if (bearer) {
    const expiry = activeTokens.get(bearer);
    if (expiry && expiry > Date.now()) {
      return next();
    }
    if (expiry) activeTokens.delete(bearer);
  }

  return res.status(401).json({ error: 'Inspector authentication required.' });
}

export function verifyInspectorPassword(candidate) {
  const expected = process.env.INSPECTOR_PASSWORD || 'medicheck-demo-2026';
  return timingSafeMatch(String(candidate || ''), expected);
}

function timingSafeMatch(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
