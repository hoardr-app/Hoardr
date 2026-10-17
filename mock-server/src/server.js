const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const { users, collections, items, catalogByBarcode, seedUser, seedItem } = require('./data/store');
const { issueTokens, publicUser, requireAuth } = require('./auth');

const PORT = process.env.PORT || 4000;

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

const router = express.Router();

// ---- auth ----

router.post('/auth/signup', (req, res) => {
  const { email, password, displayName } = req.body || {};
  if (!email || !password || !displayName) {
    return res.status(400).json({ error: { code: 'invalid_request', message: 'email, password and displayName are required' } });
  }
  if ([...users.values()].some(u => u.email === email)) {
    return res.status(409).json({ error: { code: 'email_taken', message: 'An account with this email already exists' } });
  }
  const user = seedUser(email, password, displayName);
  const tokens = issueTokens(user);
  res.status(201).json({ ...tokens, user: publicUser(user) });
});

router.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = [...users.values()].find(u => u.email === email && u.password === password);
  if (!user) {
    return res.status(401).json({ error: { code: 'invalid_credentials', message: 'Email or password is incorrect' } });
  }
  const tokens = issueTokens(user);
  res.json({ ...tokens, user: publicUser(user) });
});

router.post('/auth/refresh', (req, res) => {
  const { refreshToken } = req.body || {};
  const { sessions } = require('./data/store');
  const userId = refreshToken && sessions.get(refreshToken);
  const user = userId && users.get(userId);
  if (!user) {
    return res.status(401).json({ error: { code: 'invalid_refresh_token', message: 'Refresh token is invalid or expired' } });
  }
  const tokens = issueTokens(user);
  res.json({ ...tokens, user: publicUser(user) });
});

// ---- collections & items ----

router.get('/collections', requireAuth, (req, res) => {
  const mine = [...collections.values()]
    .filter(c => c.userId === req.userId)
    .map(c => ({ ...c, itemCount: [...items.values()].filter(i => i.collectionId === c.id).length }));
  res.json({ data: mine });
});

router.get('/collections/:collectionId/items', requireAuth, (req, res) => {
  const list = [...items.values()].filter(i => i.collectionId === req.params.collectionId);
  res.json({ data: list });
});

router.post('/collections/:collectionId/items', requireAuth, (req, res) => {
  const collection = collections.get(req.params.collectionId);
  if (!collection || collection.userId !== req.userId) {
    return res.status(404).json({ error: { code: 'not_found', message: 'Collection not found' } });
  }
  const { title, conditionGrade, notes, estimatedValue, isOpenToTrade, catalogItemId } = req.body || {};
  if (!title || !conditionGrade) {
    return res.status(400).json({ error: { code: 'invalid_request', message: 'title and conditionGrade are required' } });
  }
  const item = seedItem(collection.id, { title, conditionGrade, notes, estimatedValue, isOpenToTrade, catalogItemId });
  res.status(201).json(item);
});

router.get('/items/:itemId', requireAuth, (req, res) => {
  const item = items.get(req.params.itemId);
  if (!item) return res.status(404).json({ error: { code: 'not_found', message: 'Item not found' } });
  res.json(item);
});

router.patch('/items/:itemId', requireAuth, (req, res) => {
  const item = items.get(req.params.itemId);
  if (!item) return res.status(404).json({ error: { code: 'not_found', message: 'Item not found' } });
  Object.assign(item, req.body || {});
  res.json(item);
});

router.delete('/items/:itemId', requireAuth, (req, res) => {
  items.delete(req.params.itemId);
  res.status(204).send();
});

// ---- catalog ----

router.post('/catalog/scan', requireAuth, (req, res) => {
  const { barcode } = req.body || {};
  const match = barcode && catalogByBarcode.get(barcode);
  if (!match) {
    return res.status(404).json({ error: { code: 'no_catalog_match', message: 'No catalog entry found for this barcode' } });
  }
  res.json(match);
});

app.use('/api/v1', router);

app.get('/health', (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Hoardr mock server listening on http://localhost:${PORT}`);
  console.log('Demo login -> email: demo@hoardr.app  password: password123');
});
