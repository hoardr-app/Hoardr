/* eslint-env node */
// Phase C trading: catalog search, wishlist, tradeable items, suggested
// matches, and trades — offer → counteroffers → accepted → both confirm
// receipt with a proof photo → completed → ratings. Contract: openapi.yaml
// ("trading (Phase C)").
//
// A trade, as stored:
//   { id, userIds: [proposerId, recipientId], status, versions: [version],
//     acceptedAt, acceptedVersionId, completedAt, closedById, closedReason,
//     confirmations: { [userId]: { photo: { key, moderationStatus }, confirmedAt } },
//     cancellation: { userId, reason, cancelledAt } | null, createdAt, updatedAt }
//   version:  { id, number, authorId, gives: { [userId]: [snapshot] }, message, createdAt }
//   snapshot: the item as it was when those terms were proposed —
//             { itemId, title, conditionGrade, estimatedValue, photoKey }
// The API always answers from the caller's side ("you give" / "you get"), so
// the app never has to work out which side is which.

const zlib = require('zlib');
const { nanoid } = require('nanoid');
const {
  users,
  collections,
  items,
  blobs,
  uploadTickets,
  wishlist,
  trades,
  tradeRatings,
  matchNotified,
  catalogItems,
  seedCollection,
  seedItem,
} = require('./data/store');
const { requireAuth } = require('./auth');
const { notFound, badRequest, blobUrl, simulateModeration, resolveClientId, paginate } = require('./http');
const { userSummary, notify, excerpt, pick } = require('./social');
const { hasBlocked, isBlockedBetween, blockHooks } = require('./blocking');
const { reputationOf, ratingFor, serializeRating } = require('./reputation');
const { matchWant, titleSimilarity, normalizeTitle, SEARCH_THRESHOLD } = require('./matching');

const PRIORITIES = ['high', 'normal', 'low'];
const BOXES = ['action', 'waiting', 'closed'];
const MAX_WANT_TITLE = 120;
const MAX_WANT_NOTES = 300;
const MAX_ITEMS_PER_SIDE = 20;
const MAX_MESSAGE = 500;
const MAX_CANCEL_REASON = 500;
const MAX_RATING_COMMENT = 500;
const CATALOG_SEARCH_LIMIT = 20;
const OFFER_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const UPLOAD_URL_TTL_MS = 15 * 60 * 1000;

const now = () => new Date().toISOString();
const conflict = (res, code, message, details) => res.status(409).json({ error: { code, message, details: details ?? null } });
const tradeLink = trade => `hoardr://trades/${trade.id}`;
const partnerOf = (trade, userId) => trade.userIds.find(id => id !== userId);
const currentVersion = trade => trade.versions[trade.versions.length - 1];
const versionItemIds = version => Object.values(version.gives).flat().map(s => s.itemId);
const ownerOf = item => collections.get(item.collectionId)?.userId;

// ---- catalog ----

function serializeCatalogItem(entry) {
  const { barcode, ...rest } = entry;
  return rest;
}

// ---- items ----

// Can `ownerId` put `item` in an offer at all? (Being locked by an accepted
// trade is checked separately — see isFree.)
function offerableBy(item, ownerId) {
  const collection = item && collections.get(item.collectionId);
  return Boolean(
    collection && collection.userId === ownerId && collection.visibility === 'public' && collection.isTradeable && item.isOpenToTrade,
  );
}

const isFree = (item, tradeId = null) => !item.activeTradeId || item.activeTradeId === tradeId;

// `ownerId`'s items that are open to trade (locked ones included), newest first.
function tradeablesOf(ownerId) {
  return [...items.values()].filter(i => offerableBy(i, ownerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// Everyone else's free tradeable items, minus anyone blocked either way.
function othersTradeables(userId) {
  return [...items.values()].filter(i => {
    const ownerId = ownerOf(i);
    return ownerId && ownerId !== userId && !isBlockedBetween(userId, ownerId) && offerableBy(i, ownerId) && isFree(i);
  });
}

function snapshot(item) {
  const photo = item.photos.find(p => p.moderationStatus === 'approved');
  return {
    itemId: item.id,
    title: item.title,
    conditionGrade: item.conditionGrade,
    estimatedValue: item.estimatedValue,
    photoKey: photo?.key ?? null,
  };
}

function serializeTradeItem(snap, req, available) {
  const item = items.get(snap.itemId);
  return {
    id: snap.itemId,
    title: snap.title,
    conditionGrade: snap.conditionGrade,
    estimatedValue: snap.estimatedValue,
    photoUrl: snap.photoKey && blobs.has(snap.photoKey) ? blobUrl(req, snap.photoKey) : null,
    isAvailable: available,
    isChanged: Boolean(item) && (item.title !== snap.title || item.conditionGrade !== snap.conditionGrade),
  };
}

const liveTradeItem = (item, req) => serializeTradeItem(snapshot(item), req, isFree(item));

const tradePartner = (user, req) => ({ ...userSummary(user, req), ...reputationOf(user.id) });

// ---- wishlist ----

const PRIORITY_ORDER = Object.fromEntries(PRIORITIES.map((p, i) => [p, i]));

function wantsOf(userId) {
  return [...wishlist.values()]
    .filter(w => w.userId === userId)
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.createdAt.localeCompare(a.createdAt));
}

function addWant(userId, { id, catalogItemId = null, title, priority = 'normal', notes = null, at }) {
  const want = { id: id ?? `want_${nanoid(8)}`, userId, catalogItemId, title, priority, notes, createdAt: at ?? now() };
  wishlist.set(want.id, want);
  return want;
}

// Another want of `userId` for the same thing (same catalog entry, or the same
// normalised title), if any.
function duplicateWant(userId, { catalogItemId, title }, exceptId) {
  return [...wishlist.values()].find(
    w =>
      w.userId === userId &&
      w.id !== exceptId &&
      (catalogItemId ? w.catalogItemId === catalogItemId : !w.catalogItemId && normalizeTitle(w.title) === normalizeTitle(title)),
  );
}

// matchCount: on your own list, others' free tradeable items that match the
// want; on someone else's, your free tradeable items that do.
function serializeWant(want, req) {
  const candidates = want.userId === req.userId ? othersTradeables(req.userId) : tradeablesOf(req.userId).filter(i => isFree(i));
  const catalogItem = want.catalogItemId ? catalogItems.get(want.catalogItemId) : null;
  return {
    id: want.id,
    catalogItemId: want.catalogItemId,
    catalogItem: catalogItem ? serializeCatalogItem(catalogItem) : null,
    title: want.title,
    priority: want.priority,
    notes: want.notes,
    matchCount: candidates.filter(i => matchWant(want, i)).length,
    createdAt: want.createdAt,
  };
}

// Returns the cleaned notes (string or null), or undefined after a 400.
function validNotes(res, raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    badRequest(res, 'notes must be a string or null', { notes: 'invalid' });
    return undefined;
  }
  const notes = raw.trim();
  if (notes.length > MAX_WANT_NOTES) {
    badRequest(res, `notes must be at most ${MAX_WANT_NOTES} characters`, { notes: 'too_long' });
    return undefined;
  }
  return notes || null;
}

// ---- matches ----

function bestWant(wants, item) {
  let best = null;
  for (const want of wants) {
    const match = matchWant(want, item);
    if (match && (!best || match.similarity > best.similarity)) best = { ...match, want };
  }
  return best;
}

const matchedItem = (item, match, req) => ({
  item: liveTradeItem(item, req),
  wishlistEntryId: match.want.id,
  wantTitle: match.want.title,
  matchKind: match.matchKind,
  similarity: match.similarity,
});

function matchesFor(req) {
  const me = req.userId;
  const myWants = wantsOf(me);
  const myFreeItems = tradeablesOf(me).filter(i => isFree(i));
  const byUser = new Map();
  const entryFor = userId => {
    if (!byUser.has(userId)) byUser.set(userId, { theyHave: [], youHave: [], score: 0 });
    return byUser.get(userId);
  };
  for (const item of othersTradeables(me)) {
    const match = bestWant(myWants, item);
    if (!match) continue;
    const entry = entryFor(ownerOf(item));
    entry.theyHave.push(matchedItem(item, match, req));
    entry.score += match.similarity;
  }
  for (const user of users.values()) {
    if (user.id === me || isBlockedBetween(me, user.id)) continue;
    const theirWants = wantsOf(user.id);
    if (theirWants.length === 0) continue;
    for (const item of myFreeItems) {
      const match = bestWant(theirWants, item);
      if (!match) continue;
      const entry = entryFor(user.id);
      entry.youHave.push(matchedItem(item, match, req));
      entry.score += match.similarity;
    }
  }
  const bySimilarity = (a, b) => b.similarity - a.similarity;
  return [...byUser.entries()]
    .map(([userId, { theyHave, youHave, score }]) => ({
      user: tradePartner(users.get(userId), req),
      theyHave: theyHave.sort(bySimilarity),
      youHave: youHave.sort(bySimilarity),
      isMutual: theyHave.length > 0 && youHave.length > 0,
      score,
    }))
    .sort((a, b) => Number(b.isMutual) - Number(a.isMutual) || b.score - a.score)
    .map(({ score, ...match }) => match);
}

// Called by server.js when an item becomes offerable (created open to trade,
// or switched to it): tells everyone who wants it, once per want+item.
function onItemOfferable(item, opts = {}) {
  const ownerId = ownerOf(item);
  const sent = [];
  for (const want of wishlist.values()) {
    if (want.userId === ownerId || isBlockedBetween(want.userId, ownerId)) continue;
    const key = `${want.id}|${item.id}`;
    if (matchNotified.has(key) || !matchWant(want, item)) continue;
    matchNotified.add(key);
    sent.push(notify(want.userId, { type: 'match_found', actorId: ownerId, preview: excerpt(item.title), link: 'hoardr://matches' }, opts));
  }
  return sent;
}

// ---- trades: actions (shared by the routes, the seed data and /dev/simulate) ----
// `opts` is notify()'s: { at, silent }.

function termsFrom(userId, partnerId, youGive, youGet) {
  return {
    [userId]: youGive.map(id => snapshot(items.get(id))),
    [partnerId]: youGet.map(id => snapshot(items.get(id))),
  };
}

function addVersion(trade, authorId, { id, gives, message = null, at }) {
  const createdAt = at ?? now();
  trade.versions.push({ id: id ?? `tv_${nanoid(8)}`, number: trade.versions.length + 1, authorId, gives, message, createdAt });
  trade.updatedAt = createdAt;
}

function createTrade(proposerId, recipientId, { id, gives, message = null, at }, opts = {}) {
  const createdAt = at ?? now();
  const trade = {
    id: id ?? `trade_${nanoid(8)}`,
    userIds: [proposerId, recipientId],
    status: 'proposed',
    versions: [],
    acceptedAt: null,
    acceptedVersionId: null,
    completedAt: null,
    closedById: null,
    closedReason: null,
    confirmations: {},
    cancellation: null,
    createdAt,
    updatedAt: createdAt,
  };
  trades.set(trade.id, trade);
  addVersion(trade, proposerId, { gives, message, at: createdAt });
  notify(
    recipientId,
    { type: 'trade_offer_received', actorId: proposerId, tradeId: trade.id, preview: message ? excerpt(message) : null, link: tradeLink(trade) },
    { at: createdAt, ...opts },
  );
  return trade;
}

function counterTrade(trade, authorId, { id, gives, message = null, at }, opts = {}) {
  addVersion(trade, authorId, { id, gives, message, at });
  notify(
    partnerOf(trade, authorId),
    { type: 'trade_countered', actorId: authorId, tradeId: trade.id, preview: message ? excerpt(message) : null, link: tradeLink(trade) },
    { at: trade.updatedAt, ...opts },
  );
}

function closeTrade(trade, status, fields = {}, at = now()) {
  Object.assign(trade, { status, updatedAt: at }, fields);
}

// reason: timed_out | items_unavailable | blocked. A block closes silently
// (telling someone they were blocked invites harassment elsewhere).
function expireTrade(trade, reason, opts = {}) {
  closeTrade(trade, 'expired', { closedReason: reason }, opts.at);
  if (reason === 'blocked') return;
  const [a, b] = trade.userIds;
  for (const [userId, actorId] of [
    [a, b],
    [b, a],
  ]) {
    notify(userId, { type: 'trade_expired', actorId, tradeId: trade.id, link: tradeLink(trade) }, opts);
  }
}

// Item ids in the current terms that can't be traded any more (deleted, off
// trade, collection made private/untradeable, or locked by another trade).
function unavailableItemIds(trade) {
  const unavailable = [];
  for (const [ownerId, snaps] of Object.entries(currentVersion(trade).gives)) {
    for (const snap of snaps) {
      const item = items.get(snap.itemId);
      if (!item || !offerableBy(item, ownerId) || !isFree(item, trade.id)) unavailable.push(snap.itemId);
    }
  }
  return unavailable;
}

function acceptTrade(trade, accepterId, opts = {}) {
  const at = opts.at ?? now();
  const terms = currentVersion(trade);
  Object.assign(trade, { status: 'accepted', acceptedAt: at, acceptedVersionId: terms.id, updatedAt: at });
  const itemIds = new Set(versionItemIds(terms));
  itemIds.forEach(id => {
    items.get(id).activeTradeId = trade.id;
  });
  // Every other open offer with any of these items can't happen any more.
  for (const other of trades.values()) {
    if (other !== trade && other.status === 'proposed' && versionItemIds(currentVersion(other)).some(id => itemIds.has(id))) {
      expireTrade(other, 'items_unavailable', opts);
    }
  }
  notify(partnerOf(trade, accepterId), { type: 'trade_accepted', actorId: accepterId, tradeId: trade.id, link: tradeLink(trade) }, opts);
}

function declineTrade(trade, userId, opts = {}) {
  closeTrade(trade, 'declined', { closedById: userId }, opts.at);
  notify(partnerOf(trade, userId), { type: 'trade_declined', actorId: userId, tradeId: trade.id, link: tradeLink(trade) }, opts);
}

function withdrawTrade(trade, userId, opts = {}) {
  closeTrade(trade, 'withdrawn', { closedById: userId }, opts.at);
  notify(partnerOf(trade, userId), { type: 'trade_withdrawn', actorId: userId, tradeId: trade.id, link: tradeLink(trade) }, opts);
}

const unlockItems = trade =>
  versionItemIds(currentVersion(trade)).forEach(id => {
    const item = items.get(id);
    if (item?.activeTradeId === trade.id) item.activeTradeId = null;
  });

function cancelTrade(trade, userId, reason, opts = {}) {
  const at = opts.at ?? now();
  closeTrade(trade, 'cancelled', { closedById: userId, cancellation: { userId, reason, cancelledAt: at } }, at);
  unlockItems(trade);
  notify(
    partnerOf(trade, userId),
    { type: 'trade_cancelled', actorId: userId, tradeId: trade.id, preview: excerpt(reason), link: tradeLink(trade) },
    opts,
  );
}

// Both sides received their items: what each gave leaves their collection
// (photos stay in storage — the trade history still shows them).
function completeTrade(trade, at) {
  closeTrade(trade, 'completed', { completedAt: at }, at);
  versionItemIds(currentVersion(trade)).forEach(id => items.delete(id));
}

function confirmReceipt(trade, userId, photoKey, opts = {}) {
  const at = opts.at ?? now();
  const photo = { key: photoKey, moderationStatus: opts.approved ? 'approved' : 'pending' };
  if (!opts.approved) simulateModeration(photo);
  trade.confirmations[userId] = { photo, confirmedAt: at };
  trade.updatedAt = at;
  const partnerId = partnerOf(trade, userId);
  const complete = Boolean(trade.confirmations[partnerId]);
  if (complete) completeTrade(trade, at);
  notify(
    partnerId,
    { type: complete ? 'trade_completed' : 'trade_confirmed', actorId: userId, tradeId: trade.id, link: tradeLink(trade) },
    opts,
  );
}

function rateTrade(trade, raterId, { score, comment = null }, opts = {}) {
  const rateeId = partnerOf(trade, raterId);
  const at = opts.at ?? now();
  tradeRatings.push({ tradeId: trade.id, raterId, rateeId, score, comment, createdAt: at });
  trade.updatedAt = at;
  notify(
    rateeId,
    { type: 'trade_rated', actorId: raterId, tradeId: trade.id, rating: score, preview: comment ? excerpt(comment) : null, link: tradeLink(trade) },
    opts,
  );
}

// Offers left unanswered for 14 days expire. Checked lazily, before every
// trading request (the real backend would run this as a scheduled job).
function expireStale() {
  const cutoff = Date.now() - OFFER_TTL_MS;
  for (const trade of trades.values()) {
    if (trade.status === 'proposed' && Date.parse(currentVersion(trade).createdAt) < cutoff) expireTrade(trade, 'timed_out');
  }
}

// A block ends every open offer between the two (silently). Accepted trades
// carry on: items may already be in the post, and the trade can still be
// cancelled or reported.
blockHooks.push((blockerId, blockedId) => {
  for (const trade of trades.values()) {
    if (trade.status === 'proposed' && trade.userIds.includes(blockerId) && trade.userIds.includes(blockedId)) {
      expireTrade(trade, 'blocked');
    }
  }
});

// ---- trades: serialization ----

function serializeConfirmation(confirmation, isMine, req) {
  if (!confirmation) return null;
  const { photo } = confirmation;
  const showPhoto = (isMine || photo.moderationStatus === 'approved') && blobs.has(photo.key);
  return { confirmedAt: confirmation.confirmedAt, photoUrl: showPhoto ? blobUrl(req, photo.key) : null };
}

function turnOf(trade, userId) {
  if (trade.status !== 'proposed') return null;
  return currentVersion(trade).authorId === userId ? 'partner' : 'you';
}

function allowedActions(trade, userId) {
  switch (trade.status) {
    case 'proposed':
      return turnOf(trade, userId) === 'you' ? ['accept', 'counter', 'decline'] : ['withdraw'];
    case 'accepted':
      return trade.confirmations[userId] ? [] : ['confirm_received', 'cancel'];
    case 'completed':
      return ratingFor(trade.id, userId) ? [] : ['rate'];
    default:
      return [];
  }
}

const needsYou = (trade, userId) =>
  (trade.status === 'proposed' && turnOf(trade, userId) === 'you') || (trade.status === 'accepted' && !trade.confirmations[userId]);

function serializeTrade(trade, req) {
  const me = req.userId;
  const partnerId = partnerOf(trade, me);
  const current = currentVersion(trade);
  // Availability only matters while the terms can still be accepted.
  const unavailable = new Set(trade.status === 'proposed' ? unavailableItemIds(trade) : []);
  const side = (version, userId, live) =>
    version.gives[userId].map(snap => serializeTradeItem(snap, req, !live || !unavailable.has(snap.itemId)));
  const as = userId => (userId === me ? 'you' : 'partner');
  return {
    id: trade.id,
    partner: tradePartner(users.get(partnerId), req),
    status: trade.status,
    youGive: side(current, me, true),
    youGet: side(current, partnerId, true),
    versions: trade.versions.map(v => ({
      id: v.id,
      number: v.number,
      by: as(v.authorId),
      youGive: side(v, me, v === current),
      youGet: side(v, partnerId, v === current),
      message: v.message,
      createdAt: v.createdAt,
    })),
    currentVersionId: current.id,
    turn: turnOf(trade, me),
    needsYou: needsYou(trade, me),
    allowedActions: allowedActions(trade, me),
    closedBy: trade.closedById ? as(trade.closedById) : null,
    closedReason: trade.closedReason,
    confirmations: {
      you: serializeConfirmation(trade.confirmations[me], true, req),
      partner: serializeConfirmation(trade.confirmations[partnerId], false, req),
    },
    cancellation: trade.cancellation
      ? { by: as(trade.cancellation.userId), reason: trade.cancellation.reason, cancelledAt: trade.cancellation.cancelledAt }
      : null,
    ratings: {
      you: serializeRating(ratingFor(trade.id, me)),
      partner: serializeRating(ratingFor(trade.id, partnerId)),
    },
    expiresAt: trade.status === 'proposed' ? new Date(Date.parse(current.createdAt) + OFFER_TTL_MS).toISOString() : null,
    acceptedAt: trade.acceptedAt,
    completedAt: trade.completedAt,
    createdAt: trade.createdAt,
    updatedAt: trade.updatedAt,
  };
}

function inBox(trade, userId, box) {
  if (box === 'closed') return !['proposed', 'accepted'].includes(trade.status);
  if (!['proposed', 'accepted'].includes(trade.status)) return false;
  return needsYou(trade, userId) === (box === 'action');
}

// ---- route helpers ----

function participantTrade(req, res) {
  const trade = trades.get(req.params.tradeId);
  if (!trade || !trade.userIds.includes(req.userId)) {
    notFound(res, 'Trade');
    return null;
  }
  return trade;
}

function findVersion(id) {
  for (const trade of trades.values()) {
    const version = trade.versions.find(v => v.id === id);
    if (version) return { trade, version };
  }
  return null;
}

// Validates { youGive, youGet, message } against `partnerId`; returns
// { gives, message } or null after a 400/409.
function validTerms(req, res, partnerId, tradeId = null) {
  const body = req.body || {};
  const errors = {};
  for (const key of ['youGive', 'youGet']) {
    const ids = body[key];
    if (!Array.isArray(ids) || !ids.every(id => typeof id === 'string') || new Set(ids).size !== ids.length) {
      errors[key] = 'an array of distinct item ids';
    } else if (ids.length === 0 || ids.length > MAX_ITEMS_PER_SIDE) {
      errors[key] = `1-${MAX_ITEMS_PER_SIDE} items`;
    }
  }
  let message = null;
  if (body.message !== undefined && body.message !== null) {
    if (typeof body.message !== 'string') errors.message = 'string or null';
    else {
      message = body.message.trim() || null;
      if (message && message.length > MAX_MESSAGE) errors.message = `at most ${MAX_MESSAGE} characters`;
    }
  }
  if (Object.keys(errors).length) {
    badRequest(res, 'Trade terms are invalid', errors);
    return null;
  }
  const usable = ownerId => id => {
    const item = items.get(id);
    return item && offerableBy(item, ownerId) && isFree(item, tradeId);
  };
  const unavailable = [...body.youGive.filter(id => !usable(req.userId)(id)), ...body.youGet.filter(id => !usable(partnerId)(id))];
  if (unavailable.length) {
    conflict(res, 'item_unavailable', 'Some of these items can no longer be traded', { itemIds: unavailable });
    return null;
  }
  return { gives: termsFrom(req.userId, partnerId, body.youGive, body.youGet), message };
}

const sameTerms = (a, b) =>
  Object.keys(a).every(userId => {
    const ids = list => list.map(s => s.itemId).sort().join('|');
    return ids(a[userId]) === ids(b[userId] ?? []);
  });

const tradeClosed = (res, trade) => conflict(res, 'trade_closed', `This trade is ${trade.status} — that's no longer possible`);

function sendPage(req, res, list, serialize) {
  const page = paginate(req, res, list);
  if (page) res.json({ data: page.data.map(x => serialize(x, req)), nextCursor: page.nextCursor });
}

// ---- routes ----

function registerTradingRoutes(router) {
  router.use(['/trades', '/matches'], (_req, _res, next) => {
    expireStale();
    next();
  });

  // ---- catalog ----

  router.get('/catalog/search', requireAuth, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2) return badRequest(res, 'q must be at least 2 characters', { q: 'too_short' });
    const needle = normalizeTitle(q);
    const results = [...catalogItems.values()]
      .map(entry => ({
        entry,
        score: normalizeTitle(entry.name).includes(needle) ? 1 : titleSimilarity(q, entry.name),
      }))
      .filter(r => r.score >= SEARCH_THRESHOLD)
      .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name))
      .slice(0, CATALOG_SEARCH_LIMIT)
      .map(r => serializeCatalogItem(r.entry));
    res.json({ data: results });
  });

  // ---- wishlist ----

  router.get('/wishlist', requireAuth, (req, res) => {
    res.json({ data: wantsOf(req.userId).map(w => serializeWant(w, req)) });
  });

  router.post('/wishlist', requireAuth, (req, res) => {
    const resolved = resolveClientId(req, res, id => wishlist.get(id), w => w.userId === req.userId);
    if (!resolved) return;
    if (resolved.replay) return res.json(serializeWant(resolved.replay, req));
    const body = req.body || {};
    const hasCatalog = body.catalogItemId !== undefined && body.catalogItemId !== null;
    const hasTitle = body.title !== undefined && body.title !== null;
    if (hasCatalog === hasTitle) return badRequest(res, 'Send either catalogItemId or title', { catalogItemId: 'xor title' });
    let title;
    if (hasCatalog) {
      const entry = catalogItems.get(body.catalogItemId);
      if (!entry) return badRequest(res, 'Unknown catalog item', { catalogItemId: 'unknown' });
      title = entry.name;
    } else {
      title = typeof body.title === 'string' ? body.title.trim() : '';
      if (title.length === 0 || title.length > MAX_WANT_TITLE) return badRequest(res, `title must be 1-${MAX_WANT_TITLE} characters`, { title: 'invalid' });
    }
    const priority = body.priority ?? 'normal';
    if (!PRIORITIES.includes(priority)) return badRequest(res, `priority must be one of ${PRIORITIES.join(', ')}`, { priority: 'invalid' });
    const notes = validNotes(res, body.notes);
    if (notes === undefined) return;
    const catalogItemId = hasCatalog ? body.catalogItemId : null;
    const duplicate = duplicateWant(req.userId, { catalogItemId, title });
    if (duplicate) return conflict(res, 'already_wanted', `"${duplicate.title}" is already on your wishlist`, { wishlistEntryId: duplicate.id });
    res.status(201).json(serializeWant(addWant(req.userId, { id: resolved.id, catalogItemId, title, priority, notes }), req));
  });

  const ownWant = (req, res) => {
    const want = wishlist.get(req.params.entryId);
    if (!want || want.userId !== req.userId) {
      notFound(res, 'Wishlist entry');
      return null;
    }
    return want;
  };

  router.patch('/wishlist/:entryId', requireAuth, (req, res) => {
    const want = ownWant(req, res);
    if (!want) return;
    const body = req.body || {};
    const next = { title: want.title, priority: want.priority, notes: want.notes };
    if ('title' in body) {
      if (want.catalogItemId) return badRequest(res, 'A catalog want takes its title from the catalog', { title: 'catalog' });
      next.title = typeof body.title === 'string' ? body.title.trim() : '';
      if (next.title.length === 0 || next.title.length > MAX_WANT_TITLE) {
        return badRequest(res, `title must be 1-${MAX_WANT_TITLE} characters`, { title: 'invalid' });
      }
      const duplicate = duplicateWant(req.userId, { catalogItemId: null, title: next.title }, want.id);
      if (duplicate) return conflict(res, 'already_wanted', `"${duplicate.title}" is already on your wishlist`, { wishlistEntryId: duplicate.id });
    }
    if ('priority' in body) {
      if (!PRIORITIES.includes(body.priority)) return badRequest(res, `priority must be one of ${PRIORITIES.join(', ')}`, { priority: 'invalid' });
      next.priority = body.priority;
    }
    if ('notes' in body) {
      next.notes = validNotes(res, body.notes);
      if (next.notes === undefined) return;
    }
    Object.assign(want, next);
    res.json(serializeWant(want, req));
  });

  router.delete('/wishlist/:entryId', requireAuth, (req, res) => {
    const want = ownWant(req, res);
    if (!want) return;
    wishlist.delete(want.id);
    res.status(204).send();
  });

  // Someone who blocked you is 404 here, like the rest of /users/{id}/….
  const visibleUser = (req, res) => {
    const user = users.get(req.params.userId);
    if (!user || hasBlocked(user.id, req.userId)) {
      notFound(res, 'User');
      return null;
    }
    return user;
  };

  router.get('/users/:userId/wishlist', requireAuth, (req, res) => {
    const user = visibleUser(req, res);
    if (user) res.json({ data: wantsOf(user.id).map(w => serializeWant(w, req)) });
  });

  // ---- tradeable items & matches ----

  router.get('/me/tradeable-items', requireAuth, (req, res) => {
    res.json({ data: tradeablesOf(req.userId).map(i => liveTradeItem(i, req)) });
  });

  router.get('/users/:userId/tradeable-items', requireAuth, (req, res) => {
    const user = visibleUser(req, res);
    if (user) res.json({ data: tradeablesOf(user.id).map(i => liveTradeItem(i, req)) });
  });

  router.get('/matches/suggested', requireAuth, (req, res) => {
    res.json({ data: matchesFor(req) });
  });

  // ---- trades ----

  router.get('/trades', requireAuth, (req, res) => {
    const box = req.query.box;
    if (!BOXES.includes(box)) return badRequest(res, `box must be one of ${BOXES.join(', ')}`, { box: 'invalid' });
    const list = [...trades.values()]
      .filter(t => t.userIds.includes(req.userId) && inBox(t, req.userId, box))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));
    sendPage(req, res, list, serializeTrade);
  });

  router.get('/trades/action-count', requireAuth, (req, res) => {
    const count = [...trades.values()].filter(t => t.userIds.includes(req.userId) && needsYou(t, req.userId)).length;
    res.json({ count });
  });

  router.post('/trades', requireAuth, (req, res) => {
    const resolved = resolveClientId(req, res, id => trades.get(id), t => t.userIds[0] === req.userId);
    if (!resolved) return;
    if (resolved.replay) return res.json(serializeTrade(resolved.replay, req));
    const partner = users.get(req.body?.partnerId);
    if (!partner || hasBlocked(partner.id, req.userId)) return notFound(res, 'User');
    if (partner.id === req.userId) return badRequest(res, "You can't trade with yourself", { partnerId: 'self' });
    if (hasBlocked(req.userId, partner.id)) return conflict(res, 'blocked', "You can't trade with someone you've blocked");
    const terms = validTerms(req, res, partner.id);
    if (!terms) return;
    const trade = createTrade(req.userId, partner.id, { id: resolved.id, ...terms });
    res.status(201).json(serializeTrade(trade, req));
  });

  router.get('/trades/:tradeId', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (trade) res.json(serializeTrade(trade, req));
  });

  router.post('/trades/:tradeId/counter', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (!trade) return;
    const resolved = resolveClientId(req, res, findVersion, found => found.trade === trade && found.version.authorId === req.userId);
    if (!resolved) return;
    if (resolved.replay) return res.json(serializeTrade(trade, req));
    if (trade.status !== 'proposed') return tradeClosed(res, trade);
    if (turnOf(trade, req.userId) !== 'you') return conflict(res, 'not_your_turn', "It's the other side's turn to respond");
    const partnerId = partnerOf(trade, req.userId);
    const terms = validTerms(req, res, partnerId, trade.id);
    if (!terms) return;
    if (sameTerms(terms.gives, currentVersion(trade).gives)) {
      return badRequest(res, 'A counteroffer has to change the items', { youGive: 'unchanged', youGet: 'unchanged' });
    }
    counterTrade(trade, req.userId, { id: resolved.id, ...terms });
    res.status(201).json(serializeTrade(trade, req));
  });

  router.post('/trades/:tradeId/accept', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (!trade) return;
    const { versionId } = req.body || {};
    if (typeof versionId !== 'string') return badRequest(res, 'versionId is required', { versionId: 'required' });
    const accepted = trade.versions.find(v => v.id === trade.acceptedVersionId);
    // Retried after a lost response: same answer again.
    if (accepted && accepted.id === versionId && accepted.authorId !== req.userId) return res.json(serializeTrade(trade, req));
    if (trade.status !== 'proposed') return tradeClosed(res, trade);
    if (turnOf(trade, req.userId) !== 'you') return conflict(res, 'not_your_turn', "It's the other side's turn to respond");
    const current = currentVersion(trade);
    if (versionId !== current.id) {
      return conflict(res, 'offer_changed', 'The terms changed since you looked — review them again', { currentVersionId: current.id });
    }
    const unavailable = unavailableItemIds(trade);
    if (unavailable.length) return conflict(res, 'item_unavailable', 'Some of these items can no longer be traded', { itemIds: unavailable });
    acceptTrade(trade, req.userId);
    res.json(serializeTrade(trade, req));
  });

  router.post('/trades/:tradeId/decline', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (!trade) return;
    if (trade.status === 'declined' && trade.closedById === req.userId) return res.json(serializeTrade(trade, req));
    if (trade.status !== 'proposed') return tradeClosed(res, trade);
    if (turnOf(trade, req.userId) !== 'you') return conflict(res, 'not_your_turn', 'You can withdraw your own offer instead');
    declineTrade(trade, req.userId);
    res.json(serializeTrade(trade, req));
  });

  router.post('/trades/:tradeId/withdraw', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (!trade) return;
    if (trade.status === 'withdrawn' && trade.closedById === req.userId) return res.json(serializeTrade(trade, req));
    if (trade.status !== 'proposed') return tradeClosed(res, trade);
    if (turnOf(trade, req.userId) !== 'partner') return conflict(res, 'not_your_turn', 'You can decline their offer instead');
    withdrawTrade(trade, req.userId);
    res.json(serializeTrade(trade, req));
  });

  router.post('/trades/:tradeId/proof-photos/upload-url', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (!trade) return;
    if (trade.status !== 'accepted' || trade.confirmations[req.userId]) return tradeClosed(res, trade);
    if ((req.body || {}).contentType !== 'image/jpeg') return badRequest(res, 'contentType must be image/jpeg');
    const photoKey = `trades/${trade.id}/${req.userId}/${nanoid(12)}.jpg`;
    const signature = nanoid(24);
    const expiresAt = new Date(Date.now() + UPLOAD_URL_TTL_MS);
    uploadTickets.set(photoKey, { kind: 'trade_proof', userId: req.userId, tradeId: trade.id, signature, expiresAt });
    res.status(201).json({ uploadUrl: `${blobUrl(req, photoKey)}?signature=${signature}`, photoKey, expiresAt: expiresAt.toISOString() });
  });

  router.post('/trades/:tradeId/confirm-received', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (!trade) return;
    if (trade.confirmations[req.userId]) return res.json(serializeTrade(trade, req));
    if (trade.status !== 'accepted') return tradeClosed(res, trade);
    const { photoKey } = req.body || {};
    const ticket = typeof photoKey === 'string' ? uploadTickets.get(photoKey) : null;
    if (!ticket || ticket.kind !== 'trade_proof' || ticket.userId !== req.userId || ticket.tradeId !== trade.id || !blobs.has(photoKey)) {
      return badRequest(res, 'A proof photo is required — nothing has been uploaded under this photoKey', { photoKey: 'invalid' });
    }
    uploadTickets.delete(photoKey);
    confirmReceipt(trade, req.userId, photoKey);
    res.json(serializeTrade(trade, req));
  });

  router.post('/trades/:tradeId/cancel', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (!trade) return;
    if (trade.status === 'cancelled' && trade.closedById === req.userId) return res.json(serializeTrade(trade, req));
    if (trade.status !== 'accepted') return tradeClosed(res, trade);
    if (trade.confirmations[req.userId]) {
      return conflict(res, 'already_confirmed', "You've confirmed you received their items — report a problem instead");
    }
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length === 0 || reason.length > MAX_CANCEL_REASON) {
      return badRequest(res, `reason must be 1-${MAX_CANCEL_REASON} characters`, { reason: 'invalid' });
    }
    cancelTrade(trade, req.userId, reason);
    res.json(serializeTrade(trade, req));
  });

  router.post('/trades/:tradeId/rating', requireAuth, (req, res) => {
    const trade = participantTrade(req, res);
    if (!trade) return;
    if (trade.status !== 'completed') return tradeClosed(res, trade);
    if (ratingFor(trade.id, req.userId)) return conflict(res, 'already_rated', "You've already rated this trade");
    const { score } = req.body || {};
    if (!Number.isInteger(score) || score < 1 || score > 5) return badRequest(res, 'score must be an integer 1-5', { score: 'invalid' });
    let comment = null;
    if (req.body.comment !== undefined && req.body.comment !== null) {
      if (typeof req.body.comment !== 'string') return badRequest(res, 'comment must be a string or null', { comment: 'invalid' });
      comment = req.body.comment.trim() || null;
      if (comment && comment.length > MAX_RATING_COMMENT) {
        return badRequest(res, `comment must be at most ${MAX_RATING_COMMENT} characters`, { comment: 'too_long' });
      }
    }
    rateTrade(trade, req.userId, { score, comment });
    res.status(201).json(serializeTrade(trade, req));
  });
}

// ---- dev-only helpers (NOT part of the API contract) ----
// /dev/simulate actions (see social.js devRouter): a seeded user plays the
// other side of a trade, so the whole lifecycle can be tried on one device.
// Without `tradeId`, each action picks the most recently updated trade with
// `target` (and `actor`, if named) where it's allowed.

// A real (tiny, solid-colour) PNG so proof photos render in the app.
function solidPng(size, [r, g, b]) {
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) row.set([r, g, b], 1 + x * 3);
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: size }, () => row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function placeholderProofPhoto(trade, userId) {
  const key = `trades/${trade.id}/${userId}/${nanoid(12)}.png`;
  blobs.set(key, { buffer: solidPng(96, pick([[214, 196, 170], [170, 196, 214], [190, 214, 170]])), contentType: 'image/png' });
  return key;
}

const SAMPLE_OFFER_MESSAGES = ['Would you trade for this?', 'Saw this on your trade list — interested?', null];
const SAMPLE_COUNTER_MESSAGES = ['How about this instead?', 'Could we balance it a bit more?'];
const SAMPLE_RATING_COMMENTS = ['Smooth trade, well packed!', 'Exactly as described. Thanks!', null];

const freeTradeables = userId => tradeablesOf(userId).filter(i => isFree(i));

function devActions() {
  const failure = (status, error) => [status, { error }];
  const done = (actor, trade, extra = {}) => [200, { ok: true, actor: actor.displayName, tradeId: trade.id, status: trade.status, ...extra }];

  // Finds the trade to act on: (trade, actorId) => boolean says where the
  // simulated actor may do this.
  function findTrade({ targetUser, actorUser, body }, allowed) {
    const candidates = body.tradeId
      ? [trades.get(body.tradeId)].filter(Boolean)
      : [...trades.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const trade = candidates.find(t => {
      if (!t.userIds.includes(targetUser.id)) return false;
      const actorId = partnerOf(t, targetUser.id);
      return (!actorUser || actorUser.id === actorId) && allowed(t, actorId);
    });
    return trade ? { trade, actor: users.get(partnerOf(trade, targetUser.id)) } : null;
  }

  const theirTurn = (t, actorId) => t.status === 'proposed' && currentVersion(t).authorId !== actorId;
  const unconfirmed = (t, actorId) => t.status === 'accepted' && !t.confirmations[actorId];
  const notFoundFor = what => failure(404, `No trade where the simulated user can ${what} (pass tradeId / actor to pick one)`);

  return {
    trade_propose({ targetUser, actorUser }) {
      const theirs = freeTradeables(targetUser.id);
      if (theirs.length === 0) return failure(409, `${targetUser.email} has no items open to trade`);
      const actors = actorUser
        ? [actorUser]
        : [...users.values()].filter(u => u.id !== targetUser.id && u.password && !isBlockedBetween(u.id, targetUser.id)).sort(() => Math.random() - 0.5);
      const actor = actors.find(u => freeTradeables(u.id).length > 0);
      if (!actor) return failure(409, 'No other user has items open to trade');
      const gives = termsFrom(actor.id, targetUser.id, [pick(freeTradeables(actor.id)).id], [pick(theirs).id]);
      return done(actor, createTrade(actor.id, targetUser.id, { gives, message: pick(SAMPLE_OFFER_MESSAGES) }));
    },

    trade_counter(ctx) {
      const found = findTrade(ctx, theirTurn);
      if (!found) return notFoundFor('counter');
      const { trade, actor } = found;
      const target = ctx.targetUser.id;
      const terms = currentVersion(trade).gives;
      const stillFree = (ownerId, snaps) =>
        snaps.map(s => items.get(s.itemId)).filter(i => i && offerableBy(i, ownerId) && isFree(i, trade.id)).map(i => i.id);
      const actorGives = stillFree(actor.id, terms[actor.id]);
      let actorGets = stillFree(target, terms[target]);
      const extra = freeTradeables(target).find(i => !actorGets.includes(i.id));
      if (extra) actorGets = [...actorGets, extra.id];
      else if (actorGets.length > 1) actorGets = actorGets.slice(0, -1);
      else return failure(409, 'Nothing sensible to change in this offer');
      if (actorGives.length === 0 || actorGets.length === 0) return failure(409, 'Too many items in this offer are no longer available');
      counterTrade(trade, actor.id, { gives: termsFrom(actor.id, target, actorGives, actorGets), message: pick(SAMPLE_COUNTER_MESSAGES) });
      return done(actor, trade);
    },

    trade_accept(ctx) {
      const found = findTrade(ctx, theirTurn);
      if (!found) return notFoundFor('accept');
      const unavailable = unavailableItemIds(found.trade);
      if (unavailable.length) return failure(409, `Items no longer available: ${unavailable.join(', ')}`);
      acceptTrade(found.trade, found.actor.id);
      return done(found.actor, found.trade);
    },

    trade_decline(ctx) {
      const found = findTrade(ctx, theirTurn);
      if (!found) return notFoundFor('decline');
      declineTrade(found.trade, found.actor.id);
      return done(found.actor, found.trade);
    },

    trade_withdraw(ctx) {
      const found = findTrade(ctx, (t, actorId) => t.status === 'proposed' && currentVersion(t).authorId === actorId);
      if (!found) return notFoundFor('withdraw');
      withdrawTrade(found.trade, found.actor.id);
      return done(found.actor, found.trade);
    },

    trade_confirm(ctx) {
      const found = findTrade(ctx, unconfirmed);
      if (!found) return notFoundFor('confirm receipt');
      confirmReceipt(found.trade, found.actor.id, placeholderProofPhoto(found.trade, found.actor.id));
      return done(found.actor, found.trade);
    },

    trade_cancel(ctx) {
      const found = findTrade(ctx, unconfirmed);
      if (!found) return notFoundFor('cancel');
      cancelTrade(found.trade, found.actor.id, ctx.body.text || "Sorry — we couldn't find a time to meet up.");
      return done(found.actor, found.trade);
    },

    trade_rate(ctx) {
      const found = findTrade(ctx, (t, actorId) => t.status === 'completed' && !ratingFor(t.id, actorId));
      if (!found) return notFoundFor('rate');
      const score = Number.isInteger(ctx.body.score) && ctx.body.score >= 1 && ctx.body.score <= 5 ? ctx.body.score : pick([4, 5]);
      rateTrade(found.trade, found.actor.id, { score, comment: ctx.body.text ?? pick(SAMPLE_RATING_COMMENTS) });
      return done(found.actor, found.trade, { score });
    },

    // Someone lists an item matching one of the target's wants → match_found.
    match({ targetUser, actorUser }) {
      const wants = wantsOf(targetUser.id);
      if (wants.length === 0) return failure(409, `${targetUser.email} has nothing on their wishlist`);
      const actor =
        actorUser ?? pick([...users.values()].filter(u => u.id !== targetUser.id && u.password && !isBlockedBetween(u.id, targetUser.id)));
      if (isBlockedBetween(actor.id, targetUser.id)) return failure(409, 'These two have blocked each other');
      const collection =
        [...collections.values()].find(c => c.userId === actor.id && c.visibility === 'public' && c.isTradeable) ??
        seedCollection(actor.id, 'Trade pile');
      const want = pick(wants);
      const item = seedItem(collection.id, {
        title: want.title,
        catalogItemId: want.catalogItemId,
        conditionGrade: collection.itemKind === 'physical' ? 'good' : null,
        isOpenToTrade: true,
      });
      const [notification] = onItemOfferable(item);
      return [200, { ok: true, actor: actor.displayName, itemId: item.id, notificationId: notification?.id ?? null }];
    },
  };
}

module.exports = {
  registerTradingRoutes,
  devActions,
  serializeCatalogItem,
  offerableBy,
  onItemOfferable,
  // for the seed data
  addWant,
  termsFrom,
  createTrade,
  counterTrade,
  acceptTrade,
  declineTrade,
  confirmReceipt,
  rateTrade,
  placeholderProofPhoto,
};
