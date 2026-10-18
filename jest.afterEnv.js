/* eslint-env jest */
// Runs in every test file after the test framework is installed (so the
// beforeEach/afterEach hooks in shared/testing/render work). Points the
// offline-sync engine at each test's own QueryClient, like App.tsx does for
// the real one.
// Real English strings in tests, so assertions read like the UI.
require('./src/app/i18n');
const { setTestQueryClientHook } = require('./src/shared/testing/render');
const { configureCollectionSync } = require('./src/features/collection/sync');

setTestQueryClientHook(configureCollectionSync);
