import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ArrowLeftRight, CircleUser, Compass, Library, Newspaper, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { FeedScreen } from '@features/feed/screens/FeedScreen';
import { DiscoverScreen } from '@features/wishlist/screens/DiscoverScreen';
import { CollectionsScreen } from '@features/collection/screens/CollectionsScreen';
import { TradesScreen } from '@features/trades/screens/TradesScreen';
import { ProfileScreen } from '@features/profile/screens/ProfileScreen';
import { useUnreadCount } from '@features/notifications/api';
import { usePushNotifications } from '@features/notifications/push';
import { useTheme } from '@shared/theme/ThemeProvider';

export type DiscoverSegment = 'wants' | 'matches';

export type MainTabParamList = {
  Feed: undefined;
  /** `segment` comes from links (hoardr://matches, hoardr://wishlist). */
  Discover: { segment?: DiscoverSegment } | undefined;
  Collection: undefined;
  Trades: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ICONS: Record<keyof MainTabParamList, LucideIcon> = {
  Feed: Newspaper,
  Discover: Compass,
  Collection: Library,
  Trades: ArrowLeftRight,
  Profile: CircleUser,
};

export function MainTabNavigator() {
  const { t } = useTranslation('app');
  const theme = useTheme();
  // Also keeps the unread count fresh app-wide (it polls while mounted).
  const unread = useUnreadCount().data ?? 0;
  usePushNotifications();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.brand,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarIcon: ({ color, size }) => {
          const Icon = TAB_ICONS[route.name];
          return <Icon color={color} size={size} />;
        },
      })}>
      <Tab.Screen name="Feed" component={FeedScreen} options={{ title: t('tabs.feed'), tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined }} />
      <Tab.Screen name="Discover" component={DiscoverScreen} options={{ title: t('tabs.discover') }} />
      <Tab.Screen name="Collection" component={CollectionsScreen} options={{ title: t('tabs.collections') }} />
      <Tab.Screen name="Trades" component={TradesScreen} options={{ title: t('tabs.trades') }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: t('tabs.profile') }} />
    </Tab.Navigator>
  );
}
