const reactNativePreset = require('@react-native/jest-preset');

// The default preset only transforms a small whitelist of packages that ship
// untranspiled ESM. Several libraries we depend on (navigation, gesture
// handler, reanimated, screens, safe-area-context) do the same, so they need
// to be added here or Jest chokes on `import` syntax inside node_modules.
const esmPackages = [
  'react-native',
  '@react-native',
  '@react-navigation',
  'react-native-gesture-handler',
  'react-native-reanimated',
  'react-native-screens',
  'react-native-safe-area-context',
  '@react-native-async-storage/async-storage',
];

module.exports = {
  ...reactNativePreset,
  transformIgnorePatterns: [`node_modules/(?!(?:${esmPackages.join('|')})/)`],
  setupFiles: [...(reactNativePreset.setupFiles ?? []), './jest.setup.js'],
  setupFilesAfterEnv: [...(reactNativePreset.setupFilesAfterEnv ?? []), './jest.afterEnv.js'],
};
