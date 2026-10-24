/* eslint-env node */
// Who has blocked whom. Kept separate (data + hooks only) so social, trading
// and safety can all use it without requiring each other.
//
// Rules (also in openapi.yaml, "Blocking"):
// - If B blocked you, B is gone for you: B's profile and everything under
//   /users/{B}/… is 404, B's posts are 404, and B never appears in search,
//   feeds, comments, notifications or matches.
// - If you blocked B, B is hidden the same way in feeds, search, comments,
//   notifications and matches, but you can still open B's profile (to unblock).
// - Either way nobody can follow or propose a trade (409 `blocked`).

const { blocks } = require('./data/store');

const hasBlocked = (blockerId, blockedId) => blocks.some(b => b.blockerId === blockerId && b.blockedId === blockedId);
const isBlockedBetween = (a, b) => hasBlocked(a, b) || hasBlocked(b, a);

// Side effects other modules attach (unfollow both ways, expire open trade
// offers): fn(blockerId, blockedId).
const blockHooks = [];

function block(blockerId, blockedId) {
  if (hasBlocked(blockerId, blockedId)) return;
  blocks.push({ blockerId, blockedId, createdAt: new Date().toISOString() });
  blockHooks.forEach(hook => hook(blockerId, blockedId));
}

function unblock(blockerId, blockedId) {
  const index = blocks.findIndex(b => b.blockerId === blockerId && b.blockedId === blockedId);
  if (index !== -1) blocks.splice(index, 1);
}

module.exports = { hasBlocked, isBlockedBetween, block, unblock, blockHooks };
