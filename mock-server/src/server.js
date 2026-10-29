/* eslint-env node */
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const { nanoid } = require('nanoid');

const {
  users,
  sessions,
  collections,
  items,
  tagCategories,
  blobs,
  uploadTickets,
  catalogByBarcode,
  seedUser,
  seedCollection,
  DEFAULT_COLLECTION_SETTINGS,
  seedItem,
  notifications,
} = require('./data/store');
const { issueTokens, requireAuth } = require('./auth');
const { notFound, badRequest, publicBaseUrl, simulateModeration, resolveClientId } = require('./http');
const { registerSocialRoutes, devRouter, serializeMe } = require('./social');
const { registerTradingRoutes, devActions, serializeCatalogItem, offerableBy, onItemOfferable } = require('./trading');
const { registerSafetyRoutes } = require('./safety');
const { registerGroupRoutes, devActions: groupDevActions, sendDueReminders } = require('./groups');
const { registerBadgeRoutes, awardAfterWrites, awardAll } = require('./badges');
const { registerSharingRoutes, shareLinkField, revokeShareLinks } = require('./sharing');

const PORT = process.env.PORT || 4000;
const CONDITION_GRADES = ['sealed', 'mint', 'near_mint', 'good', 'played', 'loose', 'signed'];
const UPLOAD_URL_TTL_MS = 15 * 60 * 1000;
const MAX_COLLECTION_NAME = 80;
const MAX_TAG_CATEGORY_NAME = 40;
const MAX_TAG_VALUE_LABEL = 60;

const app = express();
app.use(cors());
app.use(morgan('dev'));

const router = express.Router();
router.use(express.json());
router.use(awardAfterWrites);

function itemsIn(collectionId) {
  return [...items.values()]
    .filter(i => i.collectionId === collectionId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function serializeCollection(collection, req) {
  const list = itemsIn(collection.id);
  const cover = list.find(i => i.photos.length > 0)?.photos[0];
  return {
    ...collection,
    itemCount: list.length,
    totalEstimatedValue: list.reduce((sum, i) => sum + (i.estimatedValue ?? 0), 0),
    coverPhotoUrl: cover ? `${publicBaseUrl(req)}/mock-s3/${cover.key}` : null,
    ...shareLinkField(collection, req),
  };
}

const VISIBILITIES = ['public', 'private'];
const ITEM_KINDS = ['physical', 'digital'];

// Merges the settings in `body` over `current`; sends a 400 and returns null if invalid.
function resolveSettings(req, res, current) {
  const body = req.body || {};
  const next = {
    visibility: 'visibility' in body ? body.visibility : current.visibility,
    isTradeable: 'isTradeable' in body ? body.isTradeable : current.isTradeable,
    itemKind: 'itemKind' in body ? body.itemKind : current.itemKind,
  };
  const errors = {};
  if (!VISIBILITIES.includes(next.visibility)) errors.visibility = VISIBILITIES.join(' | ');
  if (typeof next.isTradeable !== 'boolean') errors.isTradeable = 'boolean';
  if (!ITEM_KINDS.includes(next.itemKind)) errors.itemKind = ITEM_KINDS.join(' | ');
  if (Object.keys(errors).length) {
    badRequest(res, 'Collection settings are invalid', errors);
    return null;
  }
  if (next.visibility === 'private' && next.isTradeable) {
    badRequest(res, "A private collection can't be open for trading — nobody else can see its items.", { isTradeable: 'private' });
    return null;
  }
  return next;
}

// Returns the trimmed name, or sends a 400/409 and returns null.
function validCollectionName(req, res, { exceptId } = {}) {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (name.length === 0 || name.length > MAX_COLLECTION_NAME) {
    badRequest(res, `Name must be 1-${MAX_COLLECTION_NAME} characters`, { name: 'invalid' });
    return null;
  }
  const taken = [...collections.values()].some(
    c => c.userId === req.userId && c.id !== exceptId && c.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    res.status(409).json({ error: { code: 'collection_name_taken', message: `You already have a collection called "${name}"` } });
    return null;
  }
  return name;
}

function findTagValue(id) {
  for (const category of tagCategories.values()) {
    const value = category.values.find(v => v.id === id);
    if (value) return { category, value };
  }
  return null;
}

function categoriesOf(collectionId) {
  return [...tagCategories.values()]
    .filter(c => c.collectionId === collectionId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function serializeCategory(category) {
  const { createdAt, ...rest } = category;
  return { ...rest, values: [...category.values].sort((a, b) => a.position - b.position) };
}

function ownedCategory(req, res) {
  const category = tagCategories.get(req.params.categoryId);
  const collection = category && collections.get(category.collectionId);
  if (!category || !collection || collection.userId !== req.userId) {
    notFound(res, 'Tag category');
    return null;
  }
  return category;
}

// Trimmed, length-checked, unique (case-insensitive) among `siblings`;
// sends 400/409 and returns null otherwise.
function validName(res, raw, { max, siblings, what }) {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (name.length === 0 || name.length > max) {
    badRequest(res, `${what} must be 1-${max} characters`);
    return null;
  }
  if (siblings.some(n => n.toLowerCase() === name.toLowerCase())) {
    res.status(409).json({ error: { code: 'name_taken', message: `"${name}" already exists` } });
    return null;
  }
  return name;
}

// Tags must reference categories of `collectionId`, values of those
// categories, and at most one value per category. Returns an error or null.
function invalidTags(tags, collectionId) {
  if (!Array.isArray(tags)) return 'tags must be an array';
  const seen = new Set();
  for (const tag of tags) {
    const category = tag && tagCategories.get(tag.categoryId);
    if (!category || category.collectionId !== collectionId) return 'Unknown tag category for this collection';
    if (!category.values.some(v => v.id === tag.valueId)) return `Unknown value for "${category.name}"`;
    if (seen.has(category.id)) return `Only one "${category.name}" per item`;
    seen.add(category.id);
  }
  return null;
}

// Other users only see approved photos (ARCHITECTURE.md §6.4).
function serializeItem(item, req) {
  const isOwner = collections.get(item.collectionId)?.userId === req.userId;
  return {
    ...item,
    activeTradeId: isOwner ? item.activeTradeId : null,
    photos: item.photos.filter(p => isOwner || p.moderationStatus === 'approved').map(p => ({
      id: p.id,
      url: `${publicBaseUrl(req)}/mock-s3/${p.key}`,
      moderationStatus: p.moderationStatus,
    })),
  };
}

// Every item/collection route goes through these: a user may only touch their
// own resources. Mirrors the IDOR checks the real backend must have
// (ARCHITECTURE.md §10). Responds 404 rather than 403 so ids can't be probed.
function ownedCollection(req, res) {
  const collection = collections.get(req.params.collectionId);
  if (!collection || collection.userId !== req.userId) {
    notFound(res, 'Collection');
    return null;
  }
  return collection;
}

function ownedItem(req, res) {
  const item = items.get(req.params.itemId);
  const collection = item && collections.get(item.collectionId);
  if (!item || !collection || collection.userId !== req.userId) {
    notFound(res, 'Item');
    return null;
  }
  return item;
}

// Read-only routes also serve other users' PUBLIC collections (profiles,
// items linked from posts). Writes always go through owned*() above.
const canSee = (req, collection) => collection.userId === req.userId || collection.visibility === 'public';

function visibleCollection(req, res) {
  const collection = collections.get(req.params.collectionId);
  if (!collection || !canSee(req, collection)) {
    notFound(res, 'Collection');
    return null;
  }
  return collection;
}

function visibleItem(req, res) {
  const item = items.get(req.params.itemId);
  const collection = item && collections.get(item.collectionId);
  if (!item || !collection || !canSee(req, collection)) {
    notFound(res, 'Item');
    return null;
  }
  return item;
}

// `collection` is the one the item is (or ends up) in: physical items need a
// condition, and only tradeable collections allow isOpenToTrade.
function validateItemFields(body, { partial, collection }) {
  const errors = {};
  if (!partial || 'title' in body) {
    if (typeof body.title !== 'string' || body.title.trim().length === 0) errors.title = 'required';
  }
  if (!partial || 'conditionGrade' in body) {
    const grade = body.conditionGrade ?? null;
    if (grade === null) {
      if (collection.itemKind === 'physical') errors.conditionGrade = 'required for physical items';
    } else if (!CONDITION_GRADES.includes(grade)) {
      errors.conditionGrade = `one of ${CONDITION_GRADES.join(', ')}`;
    }
  }
  if (body.isOpenToTrade === true && !collection.isTradeable) {
    errors.isOpenToTrade = 'this collection is not open for trading';
  }
  if ('estimatedValue' in body && body.estimatedValue !== null) {
    if (typeof body.estimatedValue !== 'number' || body.estimatedValue < 0) errors.estimatedValue = 'non-negative number or null';
  }
  return Object.keys(errors).length ? errors : null;
}

// Items in an accepted, unfinished trade are locked: they can't leave the
// trade by being deleted, moved, taken off trade or hidden (private / not
// tradeable collection). Edits that keep them tradeable are fine.
function itemInTrade(res) {
  return res.status(409).json({
    error: { code: 'item_in_trade', message: 'This item is part of an accepted trade — finish or cancel the trade first' },
  });
}

const lockedItemsIn = collectionId => itemsIn(collectionId).filter(i => i.activeTradeId);

const EDITABLE_ITEM_FIELDS =['title', 'conditionGrade', 'notes', 'estimatedValue', 'isOpenToTrade', 'catalogItemId'];

function pickItemFields(body) {
  return Object.fromEntries(EDITABLE_ITEM_FIELDS.filter(k => k in body).map(k => [k, body[k]]));
}

// ---- auth ----

router.post('/auth/signup', (req, res) => {
  const { email, password, displayName } = req.body || {};
  if (!email || !password || !displayName) {
    return badRequest(res, 'email, password and displayName are required');
  }
  if ([...users.values()].some(u => u.email === email)) {
    return res.status(409).json({ error: { code: 'email_taken', message: 'An account with this email already exists' } });
  }
  const user = seedUser(email, password, displayName);
  const tokens = issueTokens(user);
  res.status(201).json({ ...tokens, user: serializeMe(user, req) });
});

router.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = [...users.values()].find(u => u.email === email && u.password === password);
  if (!user) {
    return res.status(401).json({ error: { code: 'invalid_credentials', message: 'Email or password is incorrect' } });
  }
  const tokens = issueTokens(user);
  res.json({ ...tokens, user: serializeMe(user, req) });
});

router.post('/auth/refresh', (req, res) => {
  const { refreshToken } = req.body || {};
  const userId = refreshToken && sessions.get(refreshToken);
  const user = userId && users.get(userId);
  if (!user) {
    return res.status(401).json({ error: { code: 'invalid_refresh_token', message: 'Refresh token is invalid or expired' } });
  }
  sessions.delete(refreshToken); // rotate: each refresh token is single-use
  const tokens = issueTokens(user);
  res.json({ ...tokens, user: serializeMe(user, req) });
});

// The real backend verifies the provider's signature against its JWKS. The
// mock just reads the claims (if it's a JWT at all) so the same Google/Apple
// account maps to the same mock user across sign-ins.
function readIdTokenClaims(idToken) {
  try {
    const payload = idToken.split('.')[1];
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return {};
  }
}

router.post('/auth/oauth/:provider', (req, res) => {
  const { provider } = req.params;
  if (!['google', 'apple'].includes(provider)) {
    return notFound(res, 'Provider');
  }
  const { idToken, displayName } = req.body || {};
  if (typeof idToken !== 'string' || idToken.length === 0) {
    return res.status(401).json({ error: { code: 'invalid_id_token', message: 'Identity token is missing or invalid' } });
  }
  const claims = readIdTokenClaims(idToken);
  const subject = claims.sub || crypto.createHash('sha256').update(idToken).digest('hex').slice(0, 16);
  let user = [...users.values()].find(u => u.oauthProvider === provider && u.oauthSubject === subject);
  if (!user) {
    const email = claims.email || `${provider}_${subject}@oauth.mock`;
    const name = displayName || claims.name || email.split('@')[0];
    user = seedUser(email, null, name, { oauthProvider: provider, oauthSubject: subject });
  }
  const tokens = issueTokens(user);
  res.json({ ...tokens, user: serializeMe(user, req) });
});

// ---- collections & items ----

router.get('/collections', requireAuth, (req, res) => {
  const mine = [...collections.values()]
    .filter(c => c.userId === req.userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(c => serializeCollection(c, req));
  res.json({ data: mine });
});

router.post('/collections', requireAuth, (req, res) => {
  const resolved = resolveClientId(req, res, id => collections.get(id), c => c.userId === req.userId);
  if (!resolved) return;
  if (resolved.replay) return res.json(serializeCollection(resolved.replay, req));
  const name = validCollectionName(req, res);
  if (!name) return;
  const settings = resolveSettings(req, res, DEFAULT_COLLECTION_SETTINGS);
  if (!settings) return;
  res.status(201).json(serializeCollection(seedCollection(req.userId, name, resolved.id, settings), req));
});

router.get('/collections/:collectionId', requireAuth, (req, res) => {
  const collection = visibleCollection(req, res);
  if (!collection) return;
  res.json(serializeCollection(collection, req));
});

router.patch('/collections/:collectionId', requireAuth, (req, res) => {
  const collection = ownedCollection(req, res);
  if (!collection) return;
  let name = collection.name;
  if ('name' in (req.body || {})) {
    name = validCollectionName(req, res, { exceptId: collection.id });
    if (!name) return;
  }
  const settings = resolveSettings(req, res, collection);
  if (!settings) return;
  const hidesItems = settings.visibility === 'private' || !settings.isTradeable;
  if (hidesItems && lockedItemsIn(collection.id).length) return itemInTrade(res);
  Object.assign(collection, { name }, settings);
  if (collection.visibility === 'private') revokeShareLinks(collection.id);
  // Not tradeable (or private) any more: nothing in it can stay on offer.
  if (!collection.isTradeable) {
    itemsIn(collection.id).forEach(i => {
      i.isOpenToTrade = false;
    });
  }
  res.json(serializeCollection(collection, req));
});

router.delete('/collections/:collectionId', requireAuth, (req, res) => {
  const collection = ownedCollection(req, res);
  if (!collection) return;
  if (lockedItemsIn(collection.id).length) return itemInTrade(res);
  for (const item of itemsIn(collection.id)) {
    item.photos.forEach(p => blobs.delete(p.key));
    items.delete(item.id);
  }
  categoriesOf(collection.id).forEach(c => tagCategories.delete(c.id));
  revokeShareLinks(collection.id);
  collections.delete(collection.id);
  res.status(204).send();
});

router.get('/collections/:collectionId/items', requireAuth, (req, res) => {
  const collection = visibleCollection(req, res);
  if (!collection) return;
  res.json({ data: itemsIn(collection.id).map(i => serializeItem(i, req)) });
});

// ---- tags ----

router.get('/collections/:collectionId/tag-categories', requireAuth, (req, res) => {
  const collection = visibleCollection(req, res);
  if (!collection) return;
  res.json({ data: categoriesOf(collection.id).map(serializeCategory) });
});

router.post('/collections/:collectionId/tag-categories', requireAuth, (req, res) => {
  const collection = ownedCollection(req, res);
  if (!collection) return;
  const resolved = resolveClientId(
    req,
    res,
    id => tagCategories.get(id),
    c => c.collectionId === collection.id,
  );
  if (!resolved) return;
  if (resolved.replay) return res.json(serializeCategory(resolved.replay));
  const name = validName(res, req.body?.name, {
    max: MAX_TAG_CATEGORY_NAME,
    siblings: categoriesOf(collection.id).map(c => c.name),
    what: 'Category name',
  });
  if (!name) return;
  const id = resolved.id ?? `tagcat_${nanoid(8)}`;
  const category = { id, collectionId: collection.id, name, createdAt: new Date().toISOString(), values: [] };
  tagCategories.set(id, category);
  res.status(201).json(serializeCategory(category));
});

router.patch('/tag-categories/:categoryId', requireAuth, (req, res) => {
  const category = ownedCategory(req, res);
  if (!category) return;
  const name = validName(res, req.body?.name, {
    max: MAX_TAG_CATEGORY_NAME,
    siblings: categoriesOf(category.collectionId)
      .filter(c => c.id !== category.id)
      .map(c => c.name),
    what: 'Category name',
  });
  if (!name) return;
  category.name = name;
  res.json(serializeCategory(category));
});

router.delete('/tag-categories/:categoryId', requireAuth, (req, res) => {
  const category = ownedCategory(req, res);
  if (!category) return;
  for (const item of itemsIn(category.collectionId)) {
    item.tags = item.tags.filter(t => t.categoryId !== category.id);
  }
  tagCategories.delete(category.id);
  res.status(204).send();
});

router.post('/tag-categories/:categoryId/values', requireAuth, (req, res) => {
  const category = ownedCategory(req, res);
  if (!category) return;
  const resolved = resolveClientId(req, res, findTagValue, found => found.category.id === category.id);
  if (!resolved) return;
  if (resolved.replay) return res.json(resolved.replay.value);
  const label = validName(res, req.body?.label, {
    max: MAX_TAG_VALUE_LABEL,
    siblings: category.values.map(v => v.label),
    what: 'Value',
  });
  if (!label) return;
  const value = { id: resolved.id ?? `tagval_${nanoid(8)}`, label, position: category.values.length };
  category.values.push(value);
  res.status(201).json(value);
});

router.put('/tag-categories/:categoryId/values/order', requireAuth, (req, res) => {
  const category = ownedCategory(req, res);
  if (!category) return;
  const ids = req.body?.valueIds;
  const current = new Set(category.values.map(v => v.id));
  const valid =
    Array.isArray(ids) && ids.length === current.size && new Set(ids).size === ids.length && ids.every(id => current.has(id));
  if (!valid) {
    return badRequest(res, 'valueIds must list every value of the category exactly once');
  }
  ids.forEach((id, position) => {
    category.values.find(v => v.id === id).position = position;
  });
  res.json(serializeCategory(category));
});

router.patch('/tag-categories/:categoryId/values/:valueId', requireAuth, (req, res) => {
  const category = ownedCategory(req, res);
  if (!category) return;
  const value = category.values.find(v => v.id === req.params.valueId);
  if (!value) return notFound(res, 'Tag value');
  const label = validName(res, req.body?.label, {
    max: MAX_TAG_VALUE_LABEL,
    siblings: category.values.filter(v => v !== value).map(v => v.label),
    what: 'Value',
  });
  if (!label) return;
  value.label = label;
  res.json(value);
});

router.delete('/tag-categories/:categoryId/values/:valueId', requireAuth, (req, res) => {
  const category = ownedCategory(req, res);
  if (!category) return;
  const value = category.values.find(v => v.id === req.params.valueId);
  if (!value) return notFound(res, 'Tag value');
  for (const item of itemsIn(category.collectionId)) {
    item.tags = item.tags.filter(t => t.valueId !== value.id);
  }
  category.values = category.values
    .filter(v => v !== value)
    .sort((a, b) => a.position - b.position)
    .map((v, position) => ({ ...v, position }));
  res.status(204).send();
});

router.get('/collections/:collectionId/stats', requireAuth, (req, res) => {
  const collection = visibleCollection(req, res);
  if (!collection) return;
  const list = itemsIn(collection.id);
  res.json({
    itemCount: list.length,
    totalEstimatedValue: list.reduce((sum, i) => sum + (i.estimatedValue ?? 0), 0),
    openToTradeCount: list.filter(i => i.isOpenToTrade).length,
    completionPercent: null, // needs catalog set data — see openapi.yaml
  });
});

router.post('/collections/:collectionId/items', requireAuth, (req, res) => {
  const collection = ownedCollection(req, res);
  if (!collection) return;
  const resolved = resolveClientId(
    req,
    res,
    id => items.get(id),
    i => collections.get(i.collectionId)?.userId === req.userId,
  );
  if (!resolved) return;
  if (resolved.replay) return res.json(serializeItem(resolved.replay, req));
  const body = req.body || {};
  const errors = validateItemFields(body, { partial: false, collection });
  if (errors) return badRequest(res, 'Item is invalid', errors);
  const tags = body.tags ?? [];
  const tagError = invalidTags(tags, collection.id);
  if (tagError) return badRequest(res, tagError, { tags: 'invalid' });
  const item = seedItem(collection.id, {
    ...(resolved.id ? { id: resolved.id } : {}),
    ...pickItemFields(body),
    conditionGrade: body.conditionGrade ?? null,
    tags: tags.map(t => ({ categoryId: t.categoryId, valueId: t.valueId })),
  });
  if (offerableBy(item, req.userId)) onItemOfferable(item);
  res.status(201).json(serializeItem(item, req));
});

router.get('/items/:itemId', requireAuth, (req, res) => {
  const item = visibleItem(req, res);
  if (!item) return;
  res.json(serializeItem(item, req));
});

router.patch('/items/:itemId', requireAuth, (req, res) => {
  const item = ownedItem(req, res);
  if (!item) return;
  const body = req.body || {};
  const moves = 'collectionId' in body && body.collectionId !== item.collectionId;
  if (item.activeTradeId && (moves || body.isOpenToTrade === false)) return itemInTrade(res);
  const wasOfferable = offerableBy(item, req.userId);
  let target = collections.get(item.collectionId);
  if ('collectionId' in body) {
    target = collections.get(body.collectionId);
    if (!target || target.userId !== req.userId) {
      return badRequest(res, 'Target collection not found', { collectionId: 'unknown' });
    }
  }
  const targetCollectionId = target.id;
  const errors = validateItemFields(body, { partial: true, collection: target }) ?? {};
  // Moving a condition-less (digital) item into a physical collection needs a condition with it.
  if (target.itemKind === 'physical' && !('conditionGrade' in body) && item.conditionGrade == null) {
    errors.conditionGrade = 'required for physical items';
  }
  if (Object.keys(errors).length) return badRequest(res, 'Item is invalid', errors);
  if ('tags' in body) {
    const tagError = invalidTags(body.tags, targetCollectionId);
    if (tagError) return badRequest(res, tagError, { tags: 'invalid' });
  }
  // Everything validated — now mutate.
  if (targetCollectionId !== item.collectionId) {
    item.collectionId = targetCollectionId;
    item.tags = []; // tag categories are per collection
  }
  if ('tags' in body) {
    item.tags = body.tags.map(t => ({ categoryId: t.categoryId, valueId: t.valueId }));
  }
  Object.assign(item, pickItemFields(body));
  if (!target.isTradeable) item.isOpenToTrade = false;
  if (!wasOfferable && offerableBy(item, req.userId)) onItemOfferable(item);
  res.json(serializeItem(item, req));
});

router.delete('/items/:itemId', requireAuth, (req, res) => {
  const item = ownedItem(req, res);
  if (!item) return;
  if (item.activeTradeId) return itemInTrade(res);
  item.photos.forEach(p => blobs.delete(p.key));
  items.delete(item.id);
  res.status(204).send();
});

// ---- photos ----
// Flow (same as the real backend with S3): 1) ask for a pre-signed URL,
// 2) PUT the bytes straight to it, 3) attach the uploaded key to the item.

router.post('/items/:itemId/photos/upload-url', requireAuth, (req, res) => {
  const item = ownedItem(req, res);
  if (!item) return;
  if ((req.body || {}).contentType !== 'image/jpeg') {
    return badRequest(res, 'contentType must be image/jpeg');
  }
  const photoKey = `items/${item.id}/${nanoid(12)}.jpg`;
  const signature = nanoid(24);
  const expiresAt = new Date(Date.now() + UPLOAD_URL_TTL_MS);
  uploadTickets.set(photoKey, { kind: 'item', itemId: item.id, signature, expiresAt });
  res.status(201).json({
    uploadUrl: `${publicBaseUrl(req)}/mock-s3/${photoKey}?signature=${signature}`,
    photoKey,
    expiresAt: expiresAt.toISOString(),
  });
});

router.post('/items/:itemId/photos', requireAuth, (req, res) => {
  const item = ownedItem(req, res);
  if (!item) return;
  const { photoKey } = req.body || {};
  const ticket = photoKey && uploadTickets.get(photoKey);
  if (!ticket || ticket.kind !== 'item' || ticket.itemId !== item.id || !blobs.has(photoKey)) {
    return badRequest(res, 'Nothing has been uploaded under this photoKey');
  }
  uploadTickets.delete(photoKey);
  const photo = { id: `photo_${nanoid(8)}`, key: photoKey, moderationStatus: 'pending' };
  item.photos.push(photo);
  simulateModeration(photo);
  res.status(201).json(serializeItem({ ...item, photos: [photo] }, req).photos[0]);
});

router.delete('/items/:itemId/photos/:photoId', requireAuth, (req, res) => {
  const item = ownedItem(req, res);
  if (!item) return;
  const photo = item.photos.find(p => p.id === req.params.photoId);
  if (!photo) return notFound(res, 'Photo');
  item.photos = item.photos.filter(p => p !== photo);
  blobs.delete(photo.key);
  res.status(204).send();
});

// ---- catalog ----

router.post('/catalog/scan', requireAuth, (req, res) => {
  const { barcode } = req.body || {};
  // Scanners report UPC-A as 12 digits; the catalog is keyed by GTIN-13
  // (UPC-A with a leading 0). The real backend's catalog layer must do the same.
  const gtin13 = typeof barcode === 'string' && /^\d{12}$/.test(barcode) ? `0${barcode}` : barcode;
  const match = gtin13 && catalogByBarcode.get(gtin13);
  if (!match) {
    return res.status(404).json({ error: { code: 'no_catalog_match', message: 'No catalog entry found for this barcode' } });
  }
  res.json(serializeCatalogItem(match));
});

registerSocialRoutes(router, { serializeCollection });
registerTradingRoutes(router);
registerSafetyRoutes(router);
registerGroupRoutes(router);
registerBadgeRoutes(router);
registerSharingRoutes(router, { serializeCollection });
require('./data/socialSeed');
require('./data/tradingSeed');
require('./data/growthSeed');
// Badges the seed data already earns, and reminders for events starting
// within a day — both quietly, as if they'd happened earlier.
awardAll({ silent: true, at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() });
sendDueReminders({ silent: true });
// Seeded badges and "planned an event" notices count as seen — otherwise the
// demo inbox starts with a dozen unread rows nobody asked for.
for (const n of notifications.values()) {
  if (['badge_earned', 'event_created'].includes(n.type)) n.readAt = n.createdAt;
}

app.use('/api/v1', router);

// Dev-only helpers (outside the contract) — see devRouter() in social.js and
// devActions() in trading.js.
app.use('/dev', awardAfterWrites, devRouter({ ...devActions(), ...groupDevActions() }));

// ---- object storage stand-in (NOT part of the API contract) ----
// Plays the role of S3/R2 + CDN. Real uploads go to the bucket's pre-signed
// URL, never through the API servers.

app.put('/mock-s3/*key', express.raw({ type: 'image/*', limit: '15mb' }), (req, res) => {
  const photoKey = req.params.key.join('/');
  const ticket = uploadTickets.get(photoKey);
  if (!ticket || ticket.signature !== req.query.signature || ticket.expiresAt < new Date()) {
    return res.status(403).send('SignatureDoesNotMatch');
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).send('EmptyBody');
  }
  blobs.set(photoKey, { buffer: req.body, contentType: req.get('content-type') });
  res.status(200).send();
});

app.get('/mock-s3/*key', (req, res) => {
  const blob = blobs.get(req.params.key.join('/'));
  if (!blob) return res.status(404).send('NoSuchKey');
  res.type(blob.contentType).send(blob.buffer);
});

app.get('/health', (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Hoardr mock server listening on http://localhost:${PORT}`);
  console.log('Demo login -> email: demo@hoardr.app  password: password123');
  console.log('Other seeded users (same password): mira@hoardr.app, jonas@hoardr.app, ana@hoardr.app, sam@hoardr.app');
  console.log('Trigger a notification for the demo user: POST /dev/simulate with {"action": "react" | "comment" | "follow"} (see README)');
  console.log('Play the other side of a trade: POST /dev/simulate with {"action": "trade_propose" | "trade_counter" | "trade_accept" | "trade_decline" | "trade_withdraw" | "trade_confirm" | "trade_cancel" | "trade_rate" | "match"}');
  console.log('Shared-collection link to try: hoardr://share/demo-mira-ucs');
  console.log('Groups & events: POST /dev/simulate with {"action": "group_post" | "event_create" | "event_reminder" | "group_join"}');
  console.log(`Scannable demo barcodes: ${[...catalogByBarcode.keys()].join(', ')}`);
});
