module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    [
      'module-resolver',
      {
        root: ['./src'],
        alias: {
          '@app': './src/app',
          '@features': './src/features',
          '@shared': './src/shared',
        },
        extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
      },
    ],
    'transform-inline-environment-variables',
    // Needed because some dependency ships `export * as X from '...'` syntax
    // that Metro's default transform set doesn't handle on its own.
    '@babel/plugin-transform-export-namespace-from',
    // react-native-reanimated/plugin MUST be listed last.
    'react-native-reanimated/plugin',
  ],
};
