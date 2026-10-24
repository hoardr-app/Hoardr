/* eslint-env jest */
require('react-native-gesture-handler/jestSetup');

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest'));

// Native-only libraries (camera, provider sign-in, image processing). Tests
// exercise our screens' logic, not these SDKs, so stub them at the boundary.
// Individual tests can override any of these with jest.mocked(...).

jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'));

jest.mock('react-native-vision-camera', () => ({
  Camera: () => null,
  useCameraDevice: () => undefined,
  usePhotoOutput: () => ({ capturePhotoToFile: jest.fn() }),
  useCameraPermission: () => ({
    status: 'not-determined',
    hasPermission: false,
    canRequestPermission: true,
    requestPermission: jest.fn(async () => false),
  }),
}));

jest.mock('react-native-vision-camera-barcode-scanner', () => ({
  useBarcodeScannerOutput: () => ({}),
}));

jest.mock('@bam.tech/react-native-image-resizer', () => ({
  __esModule: true,
  default: { createResizedImage: jest.fn(async uri => ({ uri, path: uri, name: 'resized.jpg', size: 1, width: 1, height: 1 })) },
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(),
    signOut: jest.fn(async () => null),
  },
  statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED', IN_PROGRESS: 'IN_PROGRESS', PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE' },
  isErrorWithCode: error => error != null && typeof error === 'object' && 'code' in error,
  isSuccessResponse: response => response?.type === 'success',
}));

// Firebase Cloud Messaging (push). Listeners are jest.fn()s, so a test can grab
// the callback the app registered (e.g. jest.mocked(onMessage).mock.calls[0][1])
// and fire a fake push through it.
jest.mock('@react-native-firebase/messaging', () => ({
  AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2, EPHEMERAL: 3 },
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn(async () => 'test-fcm-token'),
  deleteToken: jest.fn(async () => undefined),
  requestPermission: jest.fn(async () => 1),
  onMessage: jest.fn(() => () => undefined),
  onNotificationOpenedApp: jest.fn(() => () => undefined),
  onTokenRefresh: jest.fn(() => () => undefined),
  getInitialNotification: jest.fn(async () => null),
  setBackgroundMessageHandler: jest.fn(),
}));

// Icons draw nothing under Jest (the real package loads every icon plus react-native-svg).
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: (target, name) => (name in target ? target[name] : () => null) }));

// Tests pick a photo by programming launchImageLibrary's result (default: cancelled).
jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(async () => ({ didCancel: true })),
  launchCamera: jest.fn(async () => ({ didCancel: true })),
}));

// In-memory stand-in for the OS keychain (no native module under Jest).
jest.mock('react-native-keychain', () => {
  const saved = new Map();
  return {
    setGenericPassword: jest.fn(async (username, password, { service } = {}) => {
      saved.set(service, { username, password, service });
      return true;
    }),
    getGenericPassword: jest.fn(async ({ service } = {}) => saved.get(service) ?? false),
    resetGenericPassword: jest.fn(async ({ service } = {}) => saved.delete(service)),
  };
});


// openapi-fetch captures globalThis.fetch when the API client module loads, so
// install the mock before anything imports it. Tests program it per-route via
// mockApi() in src/shared/testing/mockApi.ts; unprogrammed calls fail loudly.
global.fetch = jest.fn(async request => {
  throw new Error(`Unmocked fetch: ${request?.method ?? 'GET'} ${request?.url ?? request}`);
});
