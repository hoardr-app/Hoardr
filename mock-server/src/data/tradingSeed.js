/* eslint-env node */
// Phase C seed data: items open to trade, wishlists that produce matches, and
// trades in every interesting state for the demo user. Seeded through the same
// actions the API uses, backdated and without sending pushes. Loaded after
// socialSeed.js (needs its users).

const { users, collections, items, tradeHistory, tradeRatings, seedCollection, seedItem } = require('./store');
const {
  addWant,
  termsFrom,
  createTrade,
  counterTrade,
  acceptTrade,
  declineTrade,
  confirmReceipt,
  rateTrade,
  placeholderProofPhoto,
} = require('../trading');
const { mira, jonas, ana, sam } = require('./socialSeed');

const HOUR = 60 * 60 * 1000;
const ago = hours => new Date(Date.now() - hours * HOUR).toISOString();
const quiet = hours => ({ at: ago(hours), silent: true });

const demo = [...users.values()].find(u => u.email === 'demo@hoardr.app');
const ownedItem = (userId, title) =>
  [...items.values()].find(i => i.title === title && collections.get(i.collectionId)?.userId === userId);

// ---- items open to trade ----

const demoXwing = ownedItem(demo.id, 'LEGO Star Wars X-Wing Starfighter');
const demoZelda = ownedItem(demo.id, 'The Legend of Zelda: Tears of the Kingdom');
const demoCharizard = ownedItem(demo.id, 'Charizard — Base Set 4/102');
const demoPikachu = ownedItem(demo.id, 'Pikachu — Base Set 58/102');
const demoPikachuEx = ownedItem(demo.id, 'Pikachu ex — Surging Sparks');
const demoMewtwo = ownedItem(demo.id, 'Mewtwo — Base Set 10/102');
[demoZelda, demoCharizard, demoPikachu, demoPikachuEx, demoMewtwo].forEach(i => {
  i.isOpenToTrade = true;
});

const miraFalcon = ownedItem(mira.id, 'LEGO Millennium Falcon UCS 75192');
const miraLego = collections.get(miraFalcon.collectionId);
const miraSlave = seedItem(miraLego.id, {
  title: 'LEGO Star Wars Slave I (Boba Fett) 8097',
  conditionGrade: 'good',
  estimatedValue: 60,
  isOpenToTrade: true,
  createdAt: ago(24 * 7),
});

const jonasBlastoise = ownedItem(jonas.id, 'Blastoise — Base Set 2/102');
ownedItem(jonas.id, 'Venusaur — Base Set 15/102').isOpenToTrade = true;

const anaEarthbound = ownedItem(ana.id, 'EarthBound (SNES, CIB)');
anaEarthbound.isOpenToTrade = true;
seedItem(anaEarthbound.collectionId, {
  title: 'Chrono Trigger (SNES, cart only)',
  catalogItemId: 'cat_chrono_trigger_snes',
  conditionGrade: 'loose',
  estimatedValue: 180,
  isOpenToTrade: true,
  createdAt: ago(24 * 10),
});
const anaSwitch = seedCollection(ana.id, 'Switch games');
const anaOdyssey = seedItem(anaSwitch.id, {
  title: 'Super Mario Odyssey',
  conditionGrade: 'good',
  estimatedValue: 35,
  isOpenToTrade: true,
  createdAt: ago(24 * 9),
});

const samSealed = seedCollection(sam.id, 'Sealed Pokémon');
const samEtb = seedItem(samSealed.id, {
  title: 'Pokémon TCG: Obsidian Flames Elite Trainer Box',
  catalogItemId: 'cat_pkmn_obsidian_etb',
  conditionGrade: 'sealed',
  estimatedValue: 62.5,
  isOpenToTrade: true,
});
seedItem(samSealed.id, { title: 'Surging Sparks Elite Trainer Box', conditionGrade: 'sealed', estimatedValue: 55, isOpenToTrade: true });

// ---- wishlists (fuzzy title matches unless they name a catalog entry) ----

const want = (user, hours, fields) => addWant(user.id, { ...fields, at: ago(hours) });
want(demo, 24 * 20, { title: 'Millennium Falcon', priority: 'high', notes: 'UCS only, sealed if possible' }); // Mira's Falcon
want(demo, 24 * 15, { title: 'Blastoise Base Set', priority: 'high' }); // Jonas' Blastoise
want(demo, 24 * 12, { catalogItemId: 'cat_pkmn_obsidian_etb', title: 'Pokémon TCG: Obsidian Flames Elite Trainer Box' }); // Sam's ETB
want(demo, 24 * 8, { title: 'Chrono Trigger' }); // Ana's cart
want(demo, 24 * 2, { title: 'Super Metroid', priority: 'low' }); // nobody has it
want(mira, 24 * 30, { title: 'X-Wing Starfighter', priority: 'high' }); // the demo user's X-Wing → mutual
want(mira, 24 * 25, { title: 'Razor Crest', priority: 'low' });
want(jonas, 24 * 14, { title: 'Charizard Base Set', priority: 'high' }); // the demo user's Charizard → mutual
want(jonas, 24 * 6, { title: 'Pikachu', priority: 'low' }); // both of the demo user's Pikachus
want(ana, 24 * 9, { title: 'Zelda Tears of the Kingdom' });
want(ana, 24 * 4, { title: 'Metroid Dread', priority: 'low' });
want(sam, 24 * 2, { title: 'Pikachu ex Surging Sparks', priority: 'high' }); // the demo user's Pikachu ex

// ---- trades ----

// 1. Jonas ↔ demo, three versions — the demo user's turn.
const withJonas = createTrade(
  jonas.id,
  demo.id,
  {
    gives: termsFrom(jonas.id, demo.id, [jonasBlastoise.id], [demoCharizard.id, demoPikachuEx.id]),
    message: 'Blastoise for your Charizard and the Pikachu ex?',
    at: ago(30),
  },
  { silent: true },
);
counterTrade(
  withJonas,
  demo.id,
  {
    gives: termsFrom(demo.id, jonas.id, [demoCharizard.id], [jonasBlastoise.id]),
    message: 'Just the Charizard for the Blastoise — the Pikachu ex stays with me.',
    at: ago(20),
  },
  { silent: true },
);
counterTrade(
  withJonas,
  jonas.id,
  {
    gives: termsFrom(jonas.id, demo.id, [jonasBlastoise.id], [demoCharizard.id, demoPikachu.id]),
    message: "Fair. Throw in the Base Set Pikachu and it's a deal?",
    at: ago(3),
  },
  { silent: true },
);

// 2. Demo → Mira — waiting for Mira.
createTrade(
  demo.id,
  mira.id,
  {
    gives: termsFrom(demo.id, mira.id, [demoXwing.id], [miraSlave.id]),
    message: 'Would you take the sealed X-Wing for your Slave I?',
    at: ago(5),
  },
  { silent: true },
);

// 3. Ana ↔ demo — accepted; Ana confirmed she received the Zelda, the demo
// user still has to confirm (locks Zelda and Odyssey).
const withAna = createTrade(
  ana.id,
  demo.id,
  {
    gives: termsFrom(ana.id, demo.id, [anaOdyssey.id], [demoZelda.id]),
    message: 'Odyssey for Tears of the Kingdom? Happy to post first.',
    at: ago(72),
  },
  { silent: true },
);
acceptTrade(withAna, demo.id, quiet(48));
confirmReceipt(withAna, ana.id, placeholderProofPhoto(withAna, ana.id), { ...quiet(20), approved: true });

// 4. Demo → Sam — declined.
const withSam = createTrade(
  demo.id,
  sam.id,
  { gives: termsFrom(demo.id, sam.id, [demoPikachuEx.id], [samEtb.id]), at: ago(24 * 4) },
  { silent: true },
);
declineTrade(withSam, sam.id, quiet(24 * 3.5));

// 5. Demo ↔ Mira — completed last week; Mira rated it, the demo user hasn't.
// (Completing removes both items from their collections.)
const demoLego = collections.get(demoXwing.collectionId);
const demoTie = seedItem(demoLego.id, { title: 'LEGO TIE Fighter 75300', conditionGrade: 'sealed', estimatedValue: 40, isOpenToTrade: true });
const miraAwing = seedItem(miraLego.id, { title: 'LEGO A-Wing Starfighter 75275', conditionGrade: 'mint', estimatedValue: 230, isOpenToTrade: true });
const completed = createTrade(
  mira.id,
  demo.id,
  { gives: termsFrom(mira.id, demo.id, [miraAwing.id], [demoTie.id]), message: 'Swap? My A-Wing is complete with box.', at: ago(24 * 9) },
  { silent: true },
);
acceptTrade(completed, demo.id, quiet(24 * 8.5));
confirmReceipt(completed, mira.id, placeholderProofPhoto(completed, mira.id), { ...quiet(24 * 6.5), approved: true });
confirmReceipt(completed, demo.id, placeholderProofPhoto(completed, demo.id), { ...quiet(24 * 6), approved: true });
rateTrade(completed, mira.id, { score: 5, comment: 'Super quick, perfectly packed.' }, quiet(24 * 5.5));

// Ratings on the pre-Phase-C history, so profiles show an average.
const [withMiraBefore, withJonasBefore] = tradeHistory;
tradeRatings.push(
  { tradeId: withMiraBefore.id, raterId: mira.id, rateeId: demo.id, score: 5, comment: 'Great packing!', createdAt: ago(24 * 13) },
  { tradeId: withMiraBefore.id, raterId: demo.id, rateeId: mira.id, score: 5, comment: null, createdAt: ago(24 * 13) },
  {
    tradeId: withJonasBefore.id,
    raterId: jonas.id,
    rateeId: demo.id,
    score: 4,
    comment: 'Cards arrived a bit late, but in perfect condition.',
    createdAt: ago(24 * 29),
  },
  { tradeId: withJonasBefore.id, raterId: demo.id, rateeId: jonas.id, score: 5, comment: null, createdAt: ago(24 * 29) },
);
