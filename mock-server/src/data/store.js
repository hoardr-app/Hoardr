const { nanoid } = require('nanoid');

// Pure in-memory fixtures, reset on every server restart. This is a mock —
// no persistence, no real auth security. Never point this at anything but a
// local dev device/emulator.

const users = new Map();
const sessions = new Map(); // refreshToken -> userId
const collections = new Map();
const items = new Map();
// categoryId -> { id, collectionId, name, createdAt, values: [{ id, label, position }] }
const tagCategories = new Map();

// Stand-in for object storage (S3/R2): photoKey -> { buffer, contentType }.
const blobs = new Map();
// Outstanding pre-signed upload URLs: photoKey -> { kind: 'item' | 'avatar' | 'post',
// itemId (item) or userId (avatar/post), signature, expiresAt }.
const uploadTickets = new Map();

// ---- social (Phase B) ----
const follows = []; // { followerId, followeeId, createdAt }
// postId -> { id, authorId, text, photo: { key, moderationStatus } | null, itemId, createdAt }
const posts = new Map();
const comments = new Map(); // commentId -> { id, postId, authorId, text, createdAt }
const reactions = new Map(); // `${postId}|${userId}` -> { postId, userId, type, createdAt }
// notificationId -> { id, userId, type, actorId, postId, commentId, reaction, preview, link, readAt, createdAt }
const notifications = new Map();
const devices = new Map(); // FCM token -> { userId, platform, createdAt }
// Completed trades until Phase C models them: { id, userIds: [a, b], gave: { [userId]: [{ title }] }, completedAt }
const tradeHistory = [];

const catalogByBarcode = new Map([
  [
    '0045496590741',
    {
      id: 'cat_zelda_totk',
      source: 'igdb',
      name: 'The Legend of Zelda: Tears of the Kingdom',
      imageUrl: null,
      estimatedValue: 45,
      metadata: { platform: 'Nintendo Switch' },
    },
  ],
  [
    '5702017415498',
    {
      id: 'cat_lego_xwing',
      source: 'bricklink',
      name: 'LEGO Star Wars X-Wing Starfighter',
      imageUrl: null,
      estimatedValue: 85,
      metadata: { pieceCount: 731, setNumber: '75355' },
    },
  ],
  [
    '0820650850813',
    {
      id: 'cat_pkmn_obsidian_etb',
      source: 'tcg',
      name: 'Pokémon TCG: Obsidian Flames Elite Trainer Box',
      imageUrl: null,
      estimatedValue: 62.5,
      metadata: { set: 'Obsidian Flames', productType: 'Elite Trainer Box' },
    },
  ],
  [
    '0045557340018',
    {
      id: 'cat_funko_vader',
      source: 'upc',
      name: 'Funko Pop! Star Wars: Darth Vader #01',
      imageUrl: null,
      estimatedValue: null,
      metadata: { brand: 'Funko' },
    },
  ],
]);

function seedUser(email, password, displayName, extra = {}) {
  const id = `user_${nanoid(8)}`;
  const user = {
    id,
    email,
    password, // plaintext: mock only, never do this for real
    displayName,
    bio: null,
    avatar: null, // { key, moderationStatus } — serialized as avatarUrl
    trustScore: null,
    createdAt: new Date().toISOString(),
    ...extra,
  };
  users.set(id, user);
  // No default collection: creating one is the first step of the main flow.
  return user;
}

const DEFAULT_COLLECTION_SETTINGS = { visibility: 'public', isTradeable: true, itemKind: 'physical' };

function seedCollection(userId, name, id = `col_${nanoid(8)}`, settings = {}) {
  const collection = { id, userId, name, ...DEFAULT_COLLECTION_SETTINGS, ...settings, createdAt: new Date().toISOString() };
  collections.set(id, collection);
  return collection;
}

function seedItem(collectionId, overrides) {
  const id = overrides.id ?? `item_${nanoid(8)}`;
  const item = {
    id,
    collectionId,
    catalogItemId: null,
    title: 'Untitled item',
    notes: null,
    conditionGrade: 'good',
    estimatedValue: null,
    isOpenToTrade: false,
    tags: [], // [{ categoryId, valueId }]
    photos: [], // { id, key, moderationStatus } — serialized with a URL by the server
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  items.set(id, item);
  return item;
}

function seedTagCategory(collectionId, name, labels) {
  const id = `tagcat_${nanoid(8)}`;
  const category = {
    id,
    collectionId,
    name,
    createdAt: new Date().toISOString(),
    values: labels.map((label, position) => ({ id: `tagval_${nanoid(8)}`, label, position })),
  };
  tagCategories.set(id, category);
  return category;
}

const demoUser = seedUser('demo@hoardr.app', 'password123', 'Demo Collector');
const legoCollection = seedCollection(demoUser.id, 'LEGO Star Wars');
const switchCollection = seedCollection(demoUser.id, 'Nintendo Switch Games');

seedItem(legoCollection.id, {
  title: 'LEGO Star Wars X-Wing Starfighter',
  catalogItemId: 'cat_lego_xwing',
  conditionGrade: 'sealed',
  estimatedValue: 85,
  isOpenToTrade: true,
  notes: 'Box has a small dent on one corner, seals intact.',
});
seedItem(switchCollection.id, {
  title: 'The Legend of Zelda: Tears of the Kingdom',
  catalogItemId: 'cat_zelda_totk',
  conditionGrade: 'loose',
  estimatedValue: 45,
});

// A tagged collection to demo grouping/sorting: group by Pokémon, sort by Rarity.
const pokemonCollection = seedCollection(demoUser.id, 'Pokémon Cards');
const pokemonTag = seedTagCategory(pokemonCollection.id, 'Pokémon', ['Charizard', 'Pikachu', 'Mewtwo']);
const rarityTag = seedTagCategory(pokemonCollection.id, 'Rarity', ['Common', 'Uncommon', 'Rare', 'Holo Rare', 'EX']);
const tagsFor = (pokemon, rarity) => [
  { categoryId: pokemonTag.id, valueId: pokemonTag.values.find(v => v.label === pokemon).id },
  { categoryId: rarityTag.id, valueId: rarityTag.values.find(v => v.label === rarity).id },
];
[
  { title: 'Charizard — Base Set 4/102', conditionGrade: 'played', estimatedValue: 350, tags: tagsFor('Charizard', 'Holo Rare') },
  { title: 'Charizard ex — Obsidian Flames', conditionGrade: 'near_mint', estimatedValue: 40, tags: tagsFor('Charizard', 'EX') },
  { title: 'Pikachu — Base Set 58/102', conditionGrade: 'good', estimatedValue: 3, tags: tagsFor('Pikachu', 'Common') },
  { title: 'Pikachu ex — Surging Sparks', conditionGrade: 'mint', estimatedValue: 25, tags: tagsFor('Pikachu', 'EX') },
  { title: 'Mewtwo — Base Set 10/102', conditionGrade: 'near_mint', estimatedValue: 30, tags: tagsFor('Mewtwo', 'Holo Rare') },
].forEach((card, i) =>
  // Staggered timestamps so "newest first" is deterministic.
  seedItem(pokemonCollection.id, { ...card, createdAt: new Date(Date.now() - (i + 1) * 60_000).toISOString() }),
);

// A private, digital, not-for-trade collection: just for keeping track.
const steamCollection = seedCollection(demoUser.id, 'Steam Library', undefined, {
  visibility: 'private',
  isTradeable: false,
  itemKind: 'digital',
});
seedItem(steamCollection.id, { title: 'Hollow Knight', conditionGrade: null, estimatedValue: 15 });
seedItem(steamCollection.id, { title: 'Hades II', conditionGrade: null, estimatedValue: 30 });

module.exports = {
  users,
  sessions,
  collections,
  items,
  tagCategories,
  blobs,
  uploadTickets,
  follows,
  posts,
  comments,
  reactions,
  notifications,
  devices,
  tradeHistory,
  catalogByBarcode,
  seedUser,
  seedCollection,
  DEFAULT_COLLECTION_SETTINGS,
  seedTagCategory,
  seedItem,
};
