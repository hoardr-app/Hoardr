import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@features/auth/store';
import { CollectionDetailScreen } from '@features/collection/screens/CollectionDetailScreen';
import { CollectionFormScreen } from '@features/collection/screens/CollectionFormScreen';
import { ItemDetailScreen } from '@features/collection/screens/ItemDetailScreen';
import { ItemFormScreen } from '@features/collection/screens/ItemFormScreen';
import { BarcodeScannerScreen } from '@features/collection/screens/BarcodeScannerScreen';
import { PhotoCaptureScreen } from '@features/collection/screens/PhotoCaptureScreen';
import { TagCategoriesScreen } from '@features/collection/screens/TagCategoriesScreen';
import type { ItemPrefill } from '@features/collection/types';
import { useTheme } from '@shared/theme/ThemeProvider';
import { AuthNavigator, type AuthStackParamList } from './AuthNavigator';
import { MainTabNavigator, type MainTabParamList } from './MainTabNavigator';

// Collection/item screens live here, above the tabs, rather than in a
// per-tab stack: the tab bar is hidden while drilling into a collection, and
// screens can `replace` themselves (new collection -> its detail, scanner ->
// pre-filled form) without crossing navigators.
export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  CollectionDetail: { collectionId: string };
  /** No collectionId = create. */
  CollectionForm: { collectionId?: string } | undefined;
  /** Manage a collection's tag categories and their value order. */
  TagCategories: { collectionId: string };
  ItemDetail: { itemId: string };
  /** Create into `collectionId` (optionally pre-filled from a scan), or edit `itemId`. */
  ItemForm: { collectionId: string; prefill?: ItemPrefill } | { itemId: string };
  BarcodeScanner: { collectionId: string };
  PhotoCapture: { itemId: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function SplashScreen() {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}>
      <ActivityIndicator />
    </View>
  );
}

export function RootNavigator() {
  const theme = useTheme();
  const { t } = useTranslation('collections');
  const status = useAuthStore(s => s.status);
  const hydrate = useAuthStore(s => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (status === 'hydrating') {
    return <SplashScreen />;
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {status === 'signedIn' ? (
        <>
          <Stack.Screen name="Main" component={MainTabNavigator} />
          <Stack.Group
            screenOptions={{
              headerShown: true,
              headerStyle: { backgroundColor: theme.colors.surface },
              headerTintColor: theme.colors.textPrimary,
              contentStyle: { backgroundColor: theme.colors.background },
            }}>
            <Stack.Screen name="CollectionDetail" component={CollectionDetailScreen} options={{ title: '' }} />
            <Stack.Screen name="CollectionForm" component={CollectionFormScreen} options={{ title: t('titles.newCollection') }} />
            <Stack.Screen name="TagCategories" component={TagCategoriesScreen} options={{ title: t('titles.tags') }} />
            <Stack.Screen name="ItemDetail" component={ItemDetailScreen} options={{ title: '' }} />
            <Stack.Screen name="ItemForm" component={ItemFormScreen} options={{ title: t('titles.addItem') }} />
          </Stack.Group>
          <Stack.Group screenOptions={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}>
            <Stack.Screen name="BarcodeScanner" component={BarcodeScannerScreen} />
            <Stack.Screen name="PhotoCapture" component={PhotoCaptureScreen} />
          </Stack.Group>
        </>
      ) : (
        <Stack.Screen name="Auth" component={AuthNavigator} />
      )}
    </Stack.Navigator>
  );
}
