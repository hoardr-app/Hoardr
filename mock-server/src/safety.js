/* eslint-env node */
// Trust & safety (Phase C): reporting and blocking — both required by the app
// stores for apps with user-generated content. Contract: openapi.yaml.
// Reports only land in memory here; the real backend feeds them into the
// moderation queue (ARCHITECTURE.md §6.4).

const { nanoid } = require('nanoid');
const { users, collections, items, posts, comments, trades, reports, blocks, groups, events } = require('./data/store');
const { requireAuth } = require('./auth');
const { notFound, badRequest, resolveClientId, paginate } = require('./http');
const { userSummary, unfollow } = require('./social');
const { hasBlocked, block, unblock, blockHooks } = require('./blocking');

const TARGET_TYPES = ['user', 'item', 'post', 'comment', 'trade', 'group', 'event'];
const REASONS = ['spam', 'scam', 'offensive', 'harassment', 'inappropriate_photo', 'counterfeit', 'other'];
const MAX_DETAILS = 1000;

// Blocking someone also ends any follow between you.
blockHooks.push((blockerId, blockedId) => {
  unfollow(blockerId, blockedId);
  unfollow(blockedId, blockerId);
});

// Can `userId` see (and so report) this target? Same visibility rules as the
// routes that show it; 404 otherwise so ids can't be probed.
function reportable(userId, targetType, targetId) {
  switch (targetType) {
    case 'user': {
      const user = users.get(targetId);
      return Boolean(user && user.id !== userId && !hasBlocked(user.id, userId));
    }
    case 'item': {
      const item = items.get(targetId);
      const collection = item && collections.get(item.collectionId);
      return Boolean(collection && collection.userId !== userId && collection.visibility === 'public');
    }
    case 'post': {
      const post = posts.get(targetId);
      return Boolean(post && post.authorId !== userId && !hasBlocked(post.authorId, userId));
    }
    case 'comment': {
      const comment = comments.get(targetId);
      return Boolean(comment && comment.authorId !== userId && !hasBlocked(comment.authorId, userId));
    }
    case 'trade':
      return Boolean(trades.get(targetId)?.userIds.includes(userId));
    case 'group': {
      const group = groups.get(targetId);
      return Boolean(group && group.ownerId !== userId);
    }
    case 'event': {
      const event = events.get(targetId);
      return Boolean(event && event.createdById !== userId && !hasBlocked(event.createdById, userId));
    }
  }
  return false;
}

function serializeReport(report) {
  const { reporterId, ...rest } = report;
  return rest;
}

function registerSafetyRoutes(router) {
  router.post('/reports', requireAuth, (req, res) => {
    const resolved = resolveClientId(req, res, id => reports.get(id), r => r.reporterId === req.userId);
    if (!resolved) return;
    if (resolved.replay) return res.json(serializeReport(resolved.replay));
    const { targetType, targetId, reason } = req.body || {};
    const errors = {};
    if (!TARGET_TYPES.includes(targetType)) errors.targetType = TARGET_TYPES.join(' | ');
    if (typeof targetId !== 'string' || !targetId) errors.targetId = 'required';
    if (!REASONS.includes(reason)) errors.reason = REASONS.join(' | ');
    let details = null;
    if (req.body.details !== undefined && req.body.details !== null) {
      if (typeof req.body.details !== 'string') errors.details = 'string or null';
      else {
        details = req.body.details.trim() || null;
        if (details && details.length > MAX_DETAILS) errors.details = `at most ${MAX_DETAILS} characters`;
      }
    }
    if (reason === 'other' && !details) errors.details = 'required when the reason is "other"';
    if (Object.keys(errors).length) return badRequest(res, 'Report is invalid', errors);
    if (!reportable(req.userId, targetType, targetId)) return notFound(res, 'Report target');
    // Reporting the same thing again while the first report is open is a no-op.
    const open = [...reports.values()].find(
      r => r.reporterId === req.userId && r.targetType === targetType && r.targetId === targetId && r.status === 'open',
    );
    if (open) return res.json(serializeReport(open));
    const report = {
      id: resolved.id ?? `report_${nanoid(8)}`,
      reporterId: req.userId,
      targetType,
      targetId,
      reason,
      details,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    reports.set(report.id, report);
    console.log(`[report] ${users.get(req.userId).email} reported ${targetType} ${targetId}: ${reason}${details ? ` — ${details}` : ''}`);
    res.status(201).json(serializeReport(report));
  });

  // Unlike the other /users/{id} routes, these work even when the other user
  // has blocked you — nothing here reveals that.
  const anyUser = (req, res) => {
    const user = users.get(req.params.userId);
    if (!user) {
      notFound(res, 'User');
      return null;
    }
    if (user.id === req.userId) {
      badRequest(res, "You can't block yourself");
      return null;
    }
    return user;
  };

  router.put('/users/:userId/block', requireAuth, (req, res) => {
    const user = anyUser(req, res);
    if (!user) return;
    block(req.userId, user.id);
    res.status(204).send();
  });

  router.delete('/users/:userId/block', requireAuth, (req, res) => {
    const user = anyUser(req, res);
    if (!user) return;
    unblock(req.userId, user.id);
    res.status(204).send();
  });

  router.get('/me/blocks', requireAuth, (req, res) => {
    const list = blocks
      .filter(b => b.blockerId === req.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(b => users.get(b.blockedId));
    const page = paginate(req, res, list);
    if (page) res.json({ data: page.data.map(u => userSummary(u, req)), nextCursor: page.nextCursor });
  });
}

module.exports = { registerSafetyRoutes };
