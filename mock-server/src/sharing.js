/* eslint-env node */
// Phase D: shareable links to public collections. Contract: openapi.yaml
// (ShareLink, /collections/{id}/share-link, /share/{token}).
//
// One link per collection: { token, collectionId, createdAt } in shareLinks.
// Revoked by the owner, or automatically when the collection is made private
// or deleted (server.js calls revokeShareLinks).
//
// The URL is https://<host>/c/<token>. The real backend serves a web page
// there for people without the app, and the domain's assetlinks.json /
// apple-app-site-association make it open the app where it's installed.
// Neither exists for the mock: SHARE_BASE_URL just shapes the link (the app
// maps that path to its share screen); `hoardr://share/<token>` works too.

const { nanoid } = require('nanoid');
const { users, collections, shareLinks } = require('./data/store');
const { requireAuth } = require('./auth');
const { notFound } = require('./http');
const { userSummary } = require('./social');
const { hasBlocked } = require('./blocking');

const SHARE_BASE_URL = (process.env.SHARE_BASE_URL || 'https://hoardr.app/c').replace(/\/$/, '');

const linkOf = collectionId => [...shareLinks.values()].find(l => l.collectionId === collectionId) ?? null;

function serializeShareLink(link) {
  return link ? { token: link.token, url: `${SHARE_BASE_URL}/${link.token}`, createdAt: link.createdAt } : null;
}

// For serializeCollection: the owner sees their link (or null), nobody else gets the field.
function shareLinkField(collection, req) {
  return collection.userId === req.userId ? { shareLink: serializeShareLink(linkOf(collection.id)) } : {};
}

function revokeShareLinks(collectionId) {
  for (const link of [...shareLinks.values()]) {
    if (link.collectionId === collectionId) shareLinks.delete(link.token);
  }
}

function createShareLink(collectionId, { at } = {}) {
  const link = { token: nanoid(10), collectionId, createdAt: at ?? new Date().toISOString() };
  shareLinks.set(link.token, link);
  return link;
}

// `deps.serializeCollection` comes from server.js (collections live there).
function registerSharingRoutes(router, { serializeCollection }) {
  const ownCollection = (req, res) => {
    const collection = collections.get(req.params.collectionId);
    if (!collection || collection.userId !== req.userId) {
      notFound(res, 'Collection');
      return null;
    }
    return collection;
  };

  router.post('/collections/:collectionId/share-link', requireAuth, (req, res) => {
    const collection = ownCollection(req, res);
    if (!collection) return;
    if (collection.visibility !== 'public') {
      return res.status(409).json({
        error: { code: 'collection_private', message: 'Only public collections can be shared', details: null },
      });
    }
    const existing = linkOf(collection.id);
    if (existing) return res.json(serializeShareLink(existing));
    res.status(201).json(serializeShareLink(createShareLink(collection.id)));
  });

  router.delete('/collections/:collectionId/share-link', requireAuth, (req, res) => {
    const collection = ownCollection(req, res);
    if (!collection) return;
    revokeShareLinks(collection.id);
    res.status(204).send();
  });

  router.get('/share/:token', requireAuth, (req, res) => {
    const link = shareLinks.get(req.params.token);
    const collection = link && collections.get(link.collectionId);
    if (!collection || collection.visibility !== 'public' || hasBlocked(collection.userId, req.userId)) {
      return notFound(res, 'Shared collection');
    }
    res.json({ collection: serializeCollection(collection, req), owner: userSummary(users.get(collection.userId), req) });
  });
}

module.exports = { registerSharingRoutes, shareLinkField, revokeShareLinks, createShareLink };
