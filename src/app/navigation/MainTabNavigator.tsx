import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { FeedScreen } from '@features/feed/screens/FeedScreen';
import { DiscoverScreen } from '@features/wishlist/screens/DiscoverScreen';
import { CollectionsScreen } from '@features/collection/screens/CollectionsScreen';
import { TradesScreen } from '@features/trades/screens/TradesScreen';
import { ProfileScreen } from '@features/profile/screens/ProfileScreen';

export type MainTabParamList = {
  Feed: undefined;
  Discover: undefined;
  Collection: undefined;
  Trades: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabNavigator() {
  return (
    <Tab.Navigator screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Feed" component={FeedScreen} />
      <Tab.Screen name="Discover" component={DiscoverScreen} />
      <Tab.Screen name="Collection" component={CollectionsScreen} options={{ title: 'Collections' }} />
      <Tab.Screen name="Trades" component={TradesScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}
