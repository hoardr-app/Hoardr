/**
 * @format
 */

import { AppRegistry } from 'react-native';
import { App } from './src/app/App';
import { registerBackgroundPushHandler } from './src/features/notifications/background';
import { name as appName } from './app.json';

registerBackgroundPushHandler();
AppRegistry.registerComponent(appName, () => App);
