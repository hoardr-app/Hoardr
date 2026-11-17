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

// Queries that aren't persisted (NOT_PERSISTED) set their own 10-minute
// gcTime, overriding the test client's Infinity — their GC timers kept Jest
// from exiting when such a test file ran on its own. Unref'd timers still
// fire the same way; they just don't keep the process alive. Looked up at call
// time so jest.useFakeTimers() still applies.
const { timeoutManager } = require('@tanstack/react-query');
timeoutManager.setTimeoutProvider({
  setTimeout: (callback, delay) => {
    const id = global.setTimeout(callback, delay);
    id?.unref?.();
    return id;
  },
  clearTimeout: id => global.clearTimeout(id),
  setInterval: (callback, delay) => {
    const id = global.setInterval(callback, delay);
    id?.unref?.();
    return id;
  },
  clearInterval: id => global.clearInterval(id),
});
