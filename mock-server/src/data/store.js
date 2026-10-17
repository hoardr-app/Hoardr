const { nanoid } = require('nanoid');

// Pure in-memory fixtures, reset on every server restart. This is a mock —
// no persistence, no real auth security. Never point this at anything but a
// local dev device/emulator.

const users = new Map();
const sessions = new Map(); // refreshToken -> userId
const collections = new Map();
const items = new Map();

const catalogByBarcode = new Map([
  [
    '0045496590741',
    {
      id: 'cat_zelda_totk',
      source: 'igdb',
      name: 'The Legend of Zelda: Tears of the Kingdom',
      imageUrl: null,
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
      metadata: { pieceCount: 731, setNumber: '75355' },
    },
  ],
]);

function seedUser(email, password, displayName) {
  const id = `user_${nanoid(8)}`;
  const user = {
    id,
    email,
    password, // plaintext: mock only, never do this for real
    displayName,
    avatarUrl: null,
    trustScore: null,
    createdAt: new Date().toISOString(),
  };
  users.set(id, user);

  const collectionId = `col_${nanoid(8)}`;
  collections.set(collectionId, { id: collectionId, userId: id, name: `${displayName}'s Collection` });

  return user;
}

const demoUser = seedUser('demo@hoardr.app', 'password123', 'Demo Collector');
const demoCollection = [...collections.values()].find(c => c.userId === demoUser.id);

function seedItem(collectionId, overrides) {
  const id = `item_${nanoid(8)}`;
  const item = {
    id,
    collectionId,
    catalogItemId: null,
    title: 'Untitled item',
    notes: null,
    conditionGrade: 'good',
    estimatedValue: null,
    isOpenToTrade: false,
    photoUrls: [],
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  items.set(id, item);
  return item;
}

seedItem(demoCollection.id, {
  title: 'LEGO Star Wars X-Wing Starfighter',
  catalogItemId: 'cat_lego_xwing',
  conditionGrade: 'sealed',
  estimatedValue: 85,
  isOpenToTrade: true,
});
seedItem(demoCollection.id, {
  title: 'The Legend of Zelda: Tears of the Kingdom',
  catalogItemId: 'cat_zelda_totk',
  conditionGrade: 'loose',
  estimatedValue: 45,
});

module.exports = {
  users,
  sessions,
  collections,
  items,
  catalogByBarcode,
  seedUser,
  seedItem,
};
