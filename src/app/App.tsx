// Must come first: initialises translations before any screen module renders.
import './i18n';
import React from 'react';
import { StatusBar, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { ThemeProvider } from '@shared/theme/ThemeProvider';
import { persistOptions, queryClient } from '@shared/api/queryClient';
import { wireFocusManager, wireOnlineManager } from '@shared/offline/network';
import { startOutbox } from '@shared/offline/outbox';
import { configureCollectionSync } from '@features/collection/sync';
import { RootNavigator } from './navigation/RootNavigator';
import { linking } from './navigation/linking';
import { flushPendingAppLink, navigationRef } from './navigation/appLinks';

// Offline support: track connectivity, and sync locally saved writes to the
// server whenever we're online (see shared/offline/outbox.ts).
wireOnlineManager();
wireFocusManager();
configureCollectionSync(queryClient);
startOutbox();

export function App() {
  const isDarkMode = useColorScheme() === 'dark';

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ThemeProvider>
          <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
            <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
            <NavigationContainer ref={navigationRef} linking={linking} onReady={flushPendingAppLink}>
              <RootNavigator />
            </NavigationContainer>
          </PersistQueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
