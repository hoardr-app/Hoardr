/* eslint-env node */
// Trade history and ratings per user — what profiles and trade partners show.
// Reads both the seeded pre-Phase-C history (`tradeHistory`) and completed
// trades from the trade model.

const { trades, tradeHistory, tradeRatings } = require('./data/store');

// [{ id, partnerId, gave: [snapshot], received: [snapshot], completedAt }],
// newest first. Snapshots: { title, photoKey? }.
function completedTradesOf(userId) {
  const legacy = tradeHistory
    .filter(t => t.userIds.includes(userId))
    .map(t => {
      const partnerId = t.userIds.find(id => id !== userId);
      return { id: t.id, partnerId, gave: t.gave[userId], received: t.gave[partnerId], completedAt: t.completedAt };
    });
  const modelled = [...trades.values()]
    .filter(t => t.status === 'completed' && t.userIds.includes(userId))
    .map(t => {
      const partnerId = t.userIds.find(id => id !== userId);
      const terms = t.versions[t.versions.length - 1].gives;
      return { id: t.id, partnerId, gave: terms[userId], received: terms[partnerId], completedAt: t.completedAt };
    });
  return [...legacy, ...modelled].sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

function ratingFor(tradeId, raterId) {
  return tradeRatings.find(r => r.tradeId === tradeId && r.raterId === raterId) ?? null;
}

function serializeRating(rating) {
  return rating ? { score: rating.score, comment: rating.comment, createdAt: rating.createdAt } : null;
}

// { ratingAverage (1 decimal, null with no ratings), ratingCount, completedTradeCount }
function reputationOf(userId) {
  const received = tradeRatings.filter(r => r.rateeId === userId);
  const sum = received.reduce((total, r) => total + r.score, 0);
  return {
    ratingAverage: received.length ? Math.round((sum / received.length) * 10) / 10 : null,
    ratingCount: received.length,
    completedTradeCount: completedTradesOf(userId).length,
  };
}

module.exports = { completedTradesOf, ratingFor, serializeRating, reputationOf };
