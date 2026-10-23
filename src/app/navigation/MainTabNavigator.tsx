import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import { FeedScreen } from '@features/feed/screens/FeedScreen';
import { DiscoverScreen } from '@features/wishlist/screens/DiscoverScreen';
import { CollectionsScreen } from '@features/collection/screens/CollectionsScreen';
import { TradesScreen } from '@features/trades/screens/TradesScreen';
import { ProfileScreen } from '@features/profile/screens/ProfileScreen';
import { useUnreadCount } from '@features/notifications/api';
import { usePushNotifications } from '@features/notifications/push';

export type MainTabParamList = {
  Feed: undefined;
  Discover: undefined;
  Collection: undefined;
  Trades: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabNavigator() {
  const { t } = useTranslation('app');
  // Also keeps the unread count fresh app-wide (it polls while mounted).
  const unread = useUnreadCount().data ?? 0;
  usePushNotifications();
  return (
    <Tab.Navigator screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Feed" component={FeedScreen} options={{ title: t('tabs.feed'), tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined }} />
      <Tab.Screen name="Discover" component={DiscoverScreen} options={{ title: t('tabs.discover') }} />
      <Tab.Screen name="Collection" component={CollectionsScreen} options={{ title: t('tabs.collections') }} />
      <Tab.Screen name="Trades" component={TradesScreen} options={{ title: t('tabs.trades') }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: t('tabs.profile') }} />
    </Tab.Navigator>
  );
}
