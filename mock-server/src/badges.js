/* eslint-env node */
// Phase D: badges / milestones. Contract: openapi.yaml (Badge, UserBadge).
//
// The server owns the rules. Each badge counts something about the user and
// is earned once the count reaches its target; once earned it stays earned
// (even if, say, items are traded away later). Stored as
// { userId, badgeId, earnedAt } in earnedBadges.
//
// The mock re-checks every user's badges after each successful write request
// (`awardAfterWrites`) — fine for a handful of seeded users. The real backend
// would award them from the events that change the counts.

const { users, items, collections, posts, follows, tradeRatings, groupMembers, rsvps, earnedBadges } = require('./data/store');
const { requireAuth } = require('./auth');
const { notFound } = require('./http');
const { notify } = require('./social');
const { hasBlocked } = require('./blocking');
const { completedTradesOf } = require('./reputation');

const itemCount = userId => [...items.values()].filter(i => collections.get(i.collectionId)?.userId === userId).length;
const postCount = userId => [...posts.values()].filter(p => p.authorId === userId).length;
const followerCount = userId => follows.filter(f => f.followeeId === userId).length;
const tradeCount = userId => completedTradesOf(userId).length;
const fiveStarCount = userId => tradeRatings.filter(r => r.rateeId === userId && r.score === 5).length;
const groupCount = userId => groupMembers.filter(m => m.userId === userId).length;
const rsvpCount = userId => rsvps.filter(r => r.userId === userId).length;

// Order = display order of badges not earned yet.
const BADGES = [
  { id: 'first_item', name: 'First find', description: 'Add your first item to a collection.', category: 'collecting', target: 1, count: itemCount },
  { id: 'items_10', name: 'Shelf starter', description: 'Have 10 items in your collections.', category: 'collecting', target: 10, count: itemCount },
  { id: 'items_100', name: 'Hoarder', description: 'Have 100 items in your collections.', category: 'collecting', target: 100, count: itemCount },
  { id: 'first_post', name: 'Show and tell', description: 'Share your first post.', category: 'social', target: 1, count: postCount },
  { id: 'followers_10', name: 'Crowd pleaser', description: 'Get 10 followers.', category: 'social', target: 10, count: followerCount },
  { id: 'first_trade', name: 'First trade', description: 'Complete your first trade.', category: 'trading', target: 1, count: tradeCount },
  { id: 'trades_5', name: 'Seasoned trader', description: 'Complete 5 trades.', category: 'trading', target: 5, count: tradeCount },
  { id: 'five_stars', name: 'Five stars', description: 'Get a 5-star rating for a trade.', category: 'trading', target: 1, count: fiveStarCount },
  { id: 'first_group', name: 'Joiner', description: 'Join a group.', category: 'community', target: 1, count: groupCount },
  { id: 'first_event', name: 'See you there', description: 'Say you’re going to an event.', category: 'community', target: 1, count: rsvpCount },
];

const serializeBadge = ({ count, ...badge }) => badge;
const earned = (userId, badgeId) => earnedBadges.find(e => e.userId === userId && e.badgeId === badgeId);

// Awards whatever `userId` has newly reached. `opts` is notify()'s: seeding
// backdates (`at`) and stays silent.
function award(userId, opts = {}) {
  for (const badge of BADGES) {
    if (earned(userId, badge.id) || badge.count(userId) < badge.target) continue;
    const earnedAt = opts.at ?? new Date().toISOString();
    earnedBadges.push({ userId, badgeId: badge.id, earnedAt });
    notify(
      userId,
      { type: 'badge_earned', actorId: userId, badgeId: badge.id, preview: badge.name, link: `hoardr://badges/${badge.id}` },
      { ...opts, at: earnedAt },
    );
  }
}

function awardAll(opts) {
  for (const user of users.values()) award(user.id, opts);
}

// Express middleware: after any successful write (API or /dev/simulate),
// check everyone — a trade completing or a rating can earn the *other* person
// a badge.
function awardAfterWrites(req, res, next) {
  if (req.method !== 'GET') {
    res.on('finish', () => {
      if (res.statusCode < 400) awardAll();
    });
  }
  next();
}

function registerBadgeRoutes(router) {
  router.get('/users/:userId/badges', requireAuth, (req, res) => {
    const user = users.get(req.params.userId);
    if (!user || hasBlocked(user.id, req.userId)) return notFound(res, 'User');
    const isMe = user.id === req.userId;
    const got = earnedBadges.filter(e => e.userId === user.id).sort((a, b) => b.earnedAt.localeCompare(a.earnedAt));
    const byId = new Map(BADGES.map(b => [b.id, b]));
    const data = got.map(e => ({
      badge: serializeBadge(byId.get(e.badgeId)),
      earnedAt: e.earnedAt,
      progress: isMe ? byId.get(e.badgeId).target : null,
    }));
    if (isMe) {
      for (const badge of BADGES) {
        if (earned(user.id, badge.id)) continue;
        data.push({ badge: serializeBadge(badge), earnedAt: null, progress: Math.min(badge.count(user.id), badge.target) });
      }
    }
    res.json({ data });
  });
}

module.exports = { registerBadgeRoutes, awardAfterWrites, awardAll };
