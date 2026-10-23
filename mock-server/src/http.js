/* eslint-env node */
// Response/request helpers shared by every route module.

const MODERATION_DELAY_MS = 3000;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

function notFound(res, what) {
  return res.status(404).json({ error: { code: 'not_found', message: `${what} not found` } });
}

function badRequest(res, message, details) {
  return res.status(400).json({ error: { code: 'invalid_request', message, details: details ?? null } });
}

// Absolute base URL as the *client* sees this server (e.g. 10.0.2.2:4000 from
// the Android emulator), so photo/upload URLs we hand out are reachable.
function publicBaseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

function blobUrl(req, key) {
  return `${publicBaseUrl(req)}/mock-s3/${key}`;
}

// Simulates the async moderation worker (ARCHITECTURE.md §6.4).
function simulateModeration(photo) {
  setTimeout(() => {
    photo.moderationStatus = 'approved';
  }, MODERATION_DELAY_MS);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Client-generated ids (offline creates). Returns { id } for a fresh id (or
// undefined when the client sent none), { replay: existing } when this create
// already happened — the app retries after lost responses, so this must be a
// no-op that returns the original — or null after sending a 400/409.
function resolveClientId(req, res, find, isOwn) {
  const id = req.body?.id;
  if (id === undefined || id === null) return { id: undefined };
  if (typeof id !== 'string' || !UUID_RE.test(id)) {
    badRequest(res, 'id must be a UUID', { id: 'invalid' });
    return null;
  }
  const existing = find(id);
  if (!existing) return { id };
  if (isOwn(existing)) return { replay: existing };
  res.status(409).json({ error: { code: 'id_conflict', message: 'This id is already in use' } });
  return null;
}

// Cursor pagination over an already-sorted array. The cursor is an opaque
// offset here — fine for a mock; the real backend should use keyset cursors
// (last createdAt+id) so pages don't shift when new rows arrive.
// Returns { data, nextCursor } (data still unserialized), or null after a 400.
function paginate(req, res, list) {
  const limit = req.query.limit === undefined ? DEFAULT_PAGE_SIZE : Number(req.query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    badRequest(res, `limit must be an integer 1-${MAX_PAGE_SIZE}`, { limit: 'invalid' });
    return null;
  }
  let offset = 0;
  if (req.query.cursor !== undefined) {
    offset = Number(Buffer.from(String(req.query.cursor), 'base64url').toString('utf8'));
    if (!Number.isInteger(offset) || offset < 0) {
      badRequest(res, 'cursor is invalid', { cursor: 'invalid' });
      return null;
    }
  }
  const end = offset + limit;
  return {
    data: list.slice(offset, end),
    nextCursor: end < list.length ? Buffer.from(String(end), 'utf8').toString('base64url') : null,
  };
}

const newestFirst = (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

module.exports = {
  notFound,
  badRequest,
  publicBaseUrl,
  blobUrl,
  simulateModeration,
  resolveClientId,
  paginate,
  newestFirst,
};
