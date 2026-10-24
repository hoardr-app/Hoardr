/* eslint-env node */
// Push delivery via Firebase Cloud Messaging — the only thing Firebase is used
// for (never as a database; see docs/FRONTEND_PLAN.md §1.1).
//
// Off unless FIREBASE_SERVICE_ACCOUNT points at a service-account key JSON
// (Firebase console -> Project settings -> Service accounts). Keep that file
// outside the repo. Without it, pushes are only logged.

const path = require('path');
const { devices } = require('./data/store');

let messaging = null;

const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT;
if (keyPath) {
  try {
    const { initializeApp, cert } = require('firebase-admin/app');
    const { getMessaging } = require('firebase-admin/messaging');
    initializeApp({ credential: cert(require(path.resolve(keyPath))) });
    messaging = getMessaging();
    console.log('[push] FCM enabled');
  } catch (error) {
    console.warn(`[push] Couldn't load FIREBASE_SERVICE_ACCOUNT (${keyPath}): ${error.message} — pushes will only be logged`);
  }
}

// Tokens FCM says will never work again; drop them like the real backend should.
const DEAD_TOKEN_CODES = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];

// Fire-and-forget: a push failure must never fail the API request that caused it.
function sendPush(userId, { title, body, data }) {
  const tokens = [...devices.entries()].filter(([, d]) => d.userId === userId).map(([token]) => token);
  if (!messaging || tokens.length === 0) {
    console.log(`[push] ${messaging ? 'no devices' : 'not configured'} — to ${userId}: ${title} / ${body} ${JSON.stringify(data)}`);
    return;
  }
  messaging
    .sendEachForMulticast({ tokens, notification: { title, body }, data, android: { priority: 'high' } })
    .then(result => {
      result.responses.forEach((r, i) => {
        if (!r.success && DEAD_TOKEN_CODES.includes(r.error?.code)) devices.delete(tokens[i]);
      });
      console.log(`[push] to ${userId}: ${result.successCount}/${tokens.length} delivered — ${title}`);
    })
    .catch(error => console.warn(`[push] send failed: ${error.message}`));
}

module.exports = { sendPush };
