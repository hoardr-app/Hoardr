/* eslint-env node */
// Phase B seed data: other collectors to follow, posts for the feed, and some
// interactions so the demo user starts with notifications. Seeded through the
// same actions the API uses, backdated and without sending pushes.

const { nanoid } = require('nanoid');
const { users, items, notifications, tradeHistory, seedUser, seedCollection, seedItem } = require('./store');
const { follow, react, addComment, createPost } = require('../social');

const HOUR = 60 * 60 * 1000;
const ago = hours => new Date(Date.now() - hours * HOUR).toISOString();
const quiet = hours => ({ at: ago(hours), silent: true });

const demo = [...users.values()].find(u => u.email === 'demo@hoardr.app');
const demoXwing = [...items.values()].find(i => i.catalogItemId === 'cat_lego_xwing');

const mira = seedUser('mira@hoardr.app', 'password123', 'Mira K.', {
  bio: 'LEGO Star Wars UCS sets, mostly sealed. Always up for a trade.',
  createdAt: ago(24 * 90),
});
const jonas = seedUser('jonas@hoardr.app', 'password123', 'Jonas P.', {
  bio: 'Vintage Pokémon — Base Set to Neo. Grading nerd.',
  createdAt: ago(24 * 60),
});
const ana = seedUser('ana@hoardr.app', 'password123', 'Ana R.', {
  bio: 'Retro games, boxed and complete where possible.',
  createdAt: ago(24 * 45),
});
// No posts, nobody follows her: for trying search and a first follow.
const sam = seedUser('sam@hoardr.app', 'password123', 'Sam T.', { createdAt: ago(24 * 3) });

const miraLego = seedCollection(mira.id, 'UCS LEGO');
const miraFalcon = seedItem(miraLego.id, {
  title: 'LEGO Millennium Falcon UCS 75192',
  conditionGrade: 'sealed',
  estimatedValue: 850,
  isOpenToTrade: true,
});
seedItem(miraLego.id, { title: 'LEGO AT-AT UCS 75313', conditionGrade: 'mint', estimatedValue: 900 });
seedCollection(mira.id, 'Wishlist notes', undefined, { visibility: 'private', isTradeable: false });

const jonasCards = seedCollection(jonas.id, 'Base Set');
const jonasBlastoise = seedItem(jonasCards.id, {
  title: 'Blastoise — Base Set 2/102',
  conditionGrade: 'near_mint',
  estimatedValue: 220,
  isOpenToTrade: true,
});
seedItem(jonasCards.id, { title: 'Venusaur — Base Set 15/102', conditionGrade: 'good', estimatedValue: 90 });

const anaGames = seedCollection(ana.id, 'SNES — complete in box');
const anaEarthbound = seedItem(anaGames.id, { title: 'EarthBound (SNES, CIB)', conditionGrade: 'good', estimatedValue: 420 });

// Follow graph: the demo user follows Mira and Jonas; Jonas and Ana follow back.
follow(demo.id, mira.id, quiet(24 * 20));
follow(demo.id, jonas.id, quiet(24 * 18));
follow(jonas.id, demo.id, quiet(24 * 17));
follow(ana.id, demo.id, quiet(5));
follow(mira.id, jonas.id, quiet(24 * 10));

const demoPost = createPost(demo.id, {
  text: 'Finally got the X-Wing Starfighter — box has a tiny dent but the seals are intact. 🙌',
  itemId: demoXwing?.id ?? null,
  at: ago(6),
});
react(mira.id, demoPost, 'fire', quiet(4));
addComment(jonas.id, demoPost, 'Nice! What did you pay for it?', quiet(3));
addComment(demo.id, demoPost, 'Got it for retail at a local shop.', quiet(2.5));

const miraPost = createPost(mira.id, {
  text: 'The Falcon is still sealed and now open for trade. Looking for UCS sets or vintage Star Wars.',
  itemId: miraFalcon.id,
  at: ago(10),
});
react(demo.id, miraPost, 'love', quiet(9));
react(jonas.id, miraPost, 'wow', quiet(8));

const jonasPost = createPost(jonas.id, {
  text: 'Pulled out the Blastoise for a regrade. Centering looks way better than I remembered.',
  itemId: jonasBlastoise.id,
  at: ago(30),
});
addComment(mira.id, jonasPost, 'That centering is clean!', quiet(28));

createPost(ana.id, {
  text: 'EarthBound CIB with the player’s guide. Took me six years to find one at a fair price.',
  itemId: anaEarthbound.id,
  at: ago(2),
});
// Enough older posts that the "everyone" feed spans more than one page.
const RETRO = ['Chrono Trigger', 'Super Metroid', 'Donkey Kong Country 2', 'Secret of Mana', 'Final Fantasy VI', 'Yoshi’s Island'];
for (let i = 0; i < 24; i++) {
  createPost(ana.id, {
    text: `Retro shelf, part ${i + 1}: ${RETRO[i % RETRO.length]} — ${i % 2 ? 'loose cart' : 'boxed'}.`,
    at: ago(48 + i * 12),
  });
}

// Mark the oldest notification as read so the inbox shows both states.
const demoFollowNotification = [...notifications.values()].find(
  n => n.userId === demo.id && n.type === 'new_follower' && n.actorId === jonas.id,
);
if (demoFollowNotification) demoFollowNotification.readAt = ago(24 * 16);

// Completed trades (placeholder until Phase C models trades).
tradeHistory.push(
  {
    id: `trade_${nanoid(8)}`,
    userIds: [demo.id, mira.id],
    gave: { [demo.id]: [{ title: 'LEGO Snowspeeder 75144' }], [mira.id]: [{ title: 'LEGO Slave I 75060' }] },
    completedAt: ago(24 * 14),
  },
  {
    id: `trade_${nanoid(8)}`,
    userIds: [demo.id, jonas.id],
    gave: {
      [demo.id]: [{ title: 'Gyarados — Base Set 6/102' }, { title: 'Ninetales — Base Set 12/102' }],
      [jonas.id]: [{ title: 'Charizard ex — Obsidian Flames' }],
    },
    completedAt: ago(24 * 30),
  },
);

module.exports = { mira, jonas, ana, sam };
