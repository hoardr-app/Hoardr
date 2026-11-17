/* eslint-env node */
// Phase D seed data: groups with posts and events, and a share link. Seeded
// through the same actions the API uses, backdated and without pushes.
// Badges aren't seeded: server.js awards whatever this data already earns.
//
// The demo user starts in one group (LEGO Star Wars Fans), going to no events,
// with 9 items — so joining a group, RSVPing and adding one item each have
// something to show (Joiner is already earned; See you there and Shelf
// starter are one step away).

const { users, collections, shareLinks } = require('./store');
const { createPost } = require('../social');
const { createGroup, joinGroup, createEvent, rsvp } = require('../groups');
const { mira, jonas, ana, sam } = require('./socialSeed');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = ms => new Date(Date.now() - ms).toISOString();
// An evening `days` from now (UTC), `hours` long.
function evening(days, hours = 3) {
  const start = new Date(Date.now() + days * DAY);
  start.setUTCHours(17, 0, 0, 0);
  return { startsAt: start.toISOString(), endsAt: new Date(start.getTime() + hours * HOUR).toISOString() };
}
const quiet = ms => ({ at: ago(ms), silent: true });

const demo = [...users.values()].find(u => u.email === 'demo@hoardr.app');

// ---- LEGO Star Wars Fans (Mira's; the demo user and Jonas are members) ----
const lego = createGroup(mira.id, {
  name: 'LEGO Star Wars Fans',
  description: 'UCS sets, minifigs and everything in between. Swap meets once a month.',
  at: ago(60 * DAY),
});
joinGroup(lego.id, demo.id, { at: ago(10 * DAY) });
joinGroup(lego.id, jonas.id, { at: ago(20 * DAY) });

createPost(mira.id, { text: 'Welcome! Introduce yourself and your favourite set. 👋', groupId: lego.id, at: ago(59 * DAY) });
createPost(jonas.id, { text: 'Who has a spare Snowspeeder instruction booklet? Mine got water damage.', groupId: lego.id, at: ago(3 * DAY) });
createPost(mira.id, { text: 'Build night is tomorrow — bring a set you haven’t opened yet!', groupId: lego.id, at: ago(5 * HOUR) });

const buildNight = createEvent(
  mira.id,
  lego.id,
  {
    title: 'UCS build night',
    description: 'Bring a set you’ve been saving. Snacks provided, tables reserved until 22:00.',
    ...evening(1),
    location: 'The Dice Tower café, back room',
    city: 'Vienna',
  },
  quiet(2 * DAY),
);
rsvp(buildNight.id, jonas.id, { at: ago(DAY) });

const swapMeet = createEvent(
  mira.id,
  lego.id,
  {
    title: 'Brick swap meet',
    description: 'Monthly swap: loose bricks by weight, sets and minifigs by trade.',
    ...evening(12, 4),
    location: 'Community centre Margareten, hall B',
    city: 'Vienna',
  },
  quiet(4 * DAY),
);
rsvp(swapMeet.id, jonas.id, { at: ago(3 * DAY) });

// A past one, for the "Past" list.
const spring = createEvent(
  mira.id,
  lego.id,
  { title: 'Spring brick swap', ...evening(-30, 4), location: 'Community centre Margareten, hall B', city: 'Vienna' },
  quiet(45 * DAY),
);
rsvp(spring.id, jonas.id, { at: ago(40 * DAY) });

// ---- Retro Game Hunters (Ana's; Sam is a member) ----
const retro = createGroup(ana.id, {
  name: 'Retro Game Hunters',
  description: 'Boxed, loose, imported — if it plugs into a CRT, it belongs here.',
  at: ago(40 * DAY),
});
joinGroup(retro.id, sam.id, { at: ago(2 * DAY) });
createPost(ana.id, { text: 'Flea market season is back. Post your best finds here!', groupId: retro.id, at: ago(DAY) });
createEvent(
  ana.id,
  retro.id,
  { title: 'Retro flea market', description: null, ...evening(8, 5), location: 'Naschmarkt, meet at the U4 exit', city: 'Vienna' },
  quiet(DAY),
);

// ---- Pokémon TCG Traders (Jonas's; Mira is a member) ----
const tcg = createGroup(jonas.id, {
  name: 'Pokémon TCG Traders',
  description: 'Vintage and modern. Bring your binder.',
  at: ago(30 * DAY),
});
joinGroup(tcg.id, mira.id, { at: ago(25 * DAY) });
createEvent(
  jonas.id,
  tcg.id,
  { title: 'League night', description: 'Casual games and binder trades.', ...evening(5), location: 'Spielbar, Neubaugasse 12', city: 'Vienna' },
  quiet(3 * DAY),
);

// ---- a share link to try (Mira's public LEGO collection) ----
const miraLego = [...collections.values()].find(c => c.userId === mira.id && c.name === 'UCS LEGO');
const SEEDED_SHARE_TOKEN = 'demo-mira-ucs';
shareLinks.set(SEEDED_SHARE_TOKEN, { token: SEEDED_SHARE_TOKEN, collectionId: miraLego.id, createdAt: ago(7 * DAY) });

module.exports = { SEEDED_SHARE_TOKEN };
