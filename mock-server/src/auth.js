const { nanoid } = require('nanoid');
const { users, sessions } = require('./data/store');

// Mock token scheme: not real JWTs, just opaque ids we can look back up.
// Good enough to exercise the app's auth flow; nothing about this should be
// carried over into the real backend's implementation.

function issueTokens(user) {
  const accessToken = `mock_access_${nanoid(16)}`;
  const refreshToken = `mock_refresh_${nanoid(16)}`;
  sessions.set(accessToken, user.id);
  sessions.set(refreshToken, user.id);
  return { accessToken, refreshToken };
}

function publicUser(user) {
  const { password, ...rest } = user;
  return rest;
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = token && sessions.get(token);
  if (!userId || !users.has(userId)) {
    return res.status(401).json({ error: { code: 'unauthorized', message: 'Missing or invalid access token' } });
  }
  req.userId = userId;
  next();
}

module.exports = { issueTokens, publicUser, requireAuth };
