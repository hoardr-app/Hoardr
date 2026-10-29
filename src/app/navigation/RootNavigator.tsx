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
import { PublicCollectionScreen } from '@features/collection/screens/PublicCollectionScreen';
import { PublicItemScreen } from '@features/collection/screens/PublicItemScreen';
import { SharedCollectionScreen } from '@features/collection/screens/SharedCollectionScreen';
import type { ItemPrefill } from '@features/collection/types';
import { PostDetailScreen } from '@features/feed/screens/PostDetailScreen';
import { PostComposerScreen } from '@features/feed/screens/PostComposerScreen';
import { PostPhotoCaptureScreen } from '@features/feed/screens/PostPhotoCaptureScreen';
import { LinkItemPickerScreen } from '@features/feed/screens/LinkItemPickerScreen';
import { NotificationsScreen } from '@features/notifications/screens/NotificationsScreen';
import { InAppBanner } from '@features/notifications/banner';
import { TradeDetailScreen } from '@features/trades/screens/TradeDetailScreen';
import { TradeListScreen } from '@features/trades/screens/TradeListScreen';
import { TradeComposerScreen } from '@features/trades/screens/TradeComposerScreen';
import { TradeProofCaptureScreen } from '@features/trades/screens/TradeProofCaptureScreen';
import { RateTradeScreen } from '@features/trades/screens/RateTradeScreen';
import { ReportScreen } from '@features/safety/screens/ReportScreen';
import { BlockedUsersScreen } from '@features/safety/screens/BlockedUsersScreen';
import type { ReportTargetType } from '@features/safety/api';
import { WantFormScreen, type WantPrefill } from '@features/wishlist/screens/WantFormScreen';
import { BadgesScreen } from '@features/badges/screens/BadgesScreen';
import { BadgeDetailScreen } from '@features/badges/screens/BadgeDetailScreen';
import { GroupDetailScreen } from '@features/groups/screens/GroupDetailScreen';
import { GroupFormScreen } from '@features/groups/screens/GroupFormScreen';
import { GroupMembersScreen } from '@features/groups/screens/GroupMembersScreen';
import { EventDetailScreen } from '@features/groups/screens/EventDetailScreen';
import { EventFormScreen } from '@features/groups/screens/EventFormScreen';
import { EventAttendeesScreen } from '@features/groups/screens/EventAttendeesScreen';
import type { FollowListKind } from '@features/profile/api';
import { AvatarCaptureScreen } from '@features/profile/screens/AvatarCaptureScreen';
import { EditProfileScreen } from '@features/profile/screens/EditProfileScreen';
import { FollowListScreen } from '@features/profile/screens/FollowListScreen';
import { UserProfileScreen } from '@features/profile/screens/UserProfileScreen';
import { UserSearchScreen } from '@features/profile/screens/UserSearchScreen';
import { useTheme } from '@shared/theme/ThemeProvider';
import { AuthNavigator, type AuthStackParamList } from './AuthNavigator';
import { MainTabNavigator, type MainTabParamList } from './MainTabNavigator';
import { flushPendingAppLink, openAppLink } from './appLinks';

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
  /** Scan into a new item of `collectionId`, or (`purpose: 'want'`) back into the WantForm. */
  BarcodeScanner: { collectionId: string } | { purpose: 'want' };
  PhotoCapture: { itemId: string };
  /** Someone else's public collection / item: read-only. */
  PublicCollection: { collectionId: string };
  PublicItem: { itemId: string };
  /** A share link: resolves `token`, then becomes the collection's screen. */
  SharedCollection: { token: string };
  UserProfile: { userId: string };
  EditProfile: undefined;
  AvatarCapture: undefined;
  FollowList: { userId: string; kind: FollowListKind };
  UserSearch: undefined;
  PostDetail: { postId: string };
  /** `itemId`: "Share this find" — start the post linked to that item. `groupId`: post in that group. */
  PostComposer: { itemId?: string; groupId?: string } | undefined;
  PostPhotoCapture: undefined;
  LinkItemPicker: undefined;
  Notifications: undefined;
  TradeDetail: { tradeId: string };
  /** Everything you have open to trade. */
  TradeList: undefined;
  /** A new offer to `partnerId` (optionally with items pre-selected), or a counteroffer to `tradeId`. */
  TradeComposer: { partnerId: string; youGive?: string[]; youGet?: string[] } | { tradeId: string };
  /** "I received their items": the proof photo. */
  TradeProofCapture: { tradeId: string };
  RateTrade: { tradeId: string };
  /** `subject` says what's reported; `user` is the person behind it (offered a block afterwards). */
  Report: { targetType: ReportTargetType; targetId: string; subject: string; user?: { id: string; name: string } };
  BlockedUsers: undefined;
  /** Edit a want, or add one (optionally with what the barcode scanner found). */
  WantForm: { entryId: string } | { prefill?: WantPrefill } | undefined;
  /** All of a user's badges (yours: with the ones still to earn). */
  Badges: { userId: string };
  /** One badge; `userId` defaults to you (links). */
  BadgeDetail: { badgeId: string; userId?: string };
  GroupDetail: { groupId: string };
  /** No groupId = create. */
  GroupForm: { groupId?: string } | undefined;
  GroupMembers: { groupId: string };
  EventDetail: { eventId: string };
  /** Plan an event in `groupId`, or edit `eventId`. */
  EventForm: { groupId: string } | { eventId: string };
  EventAttendees: { eventId: string };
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
  const { t } = useTranslation(['collections', 'profile', 'feed', 'notifications', 'trades', 'wishlist', 'safety', 'badges', 'groups', 'events']);
  const status = useAuthStore(s => s.status);
  const hydrate = useAuthStore(s => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // A notification tapped while starting up (or signed out) opens once the app is showing.
  useEffect(() => {
    if (status === 'signedIn') flushPendingAppLink();
  }, [status]);

  if (status === 'hydrating') {
    return <SplashScreen />;
  }

  return (
    <View style={{ flex: 1 }}>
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
              <Stack.Screen name="PublicCollection" component={PublicCollectionScreen} options={{ title: '' }} />
              <Stack.Screen name="PublicItem" component={PublicItemScreen} options={{ title: '' }} />
              <Stack.Screen name="SharedCollection" component={SharedCollectionScreen} options={{ title: '' }} />
              <Stack.Screen name="UserProfile" component={UserProfileScreen} options={{ title: '' }} />
              <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: t('profile:titles.editProfile') }} />
              <Stack.Screen name="FollowList" component={FollowListScreen} options={{ title: '' }} />
              <Stack.Screen name="UserSearch" component={UserSearchScreen} options={{ title: t('profile:titles.search') }} />
              <Stack.Screen name="PostDetail" component={PostDetailScreen} options={{ title: t('feed:detail.title') }} />
              <Stack.Screen name="PostComposer" component={PostComposerScreen} options={{ title: t('feed:composer.title'), presentation: 'modal' }} />
              <Stack.Screen name="LinkItemPicker" component={LinkItemPickerScreen} options={{ title: t('feed:linkItem.title') }} />
              <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: t('notifications:title') }} />
              <Stack.Screen name="TradeDetail" component={TradeDetailScreen} options={{ title: t('trades:detail.title') }} />
              <Stack.Screen name="TradeList" component={TradeListScreen} options={{ title: t('trades:tradeList.title') }} />
              <Stack.Screen name="TradeComposer" component={TradeComposerScreen} options={{ title: t('trades:composer.proposeTitle'), presentation: 'modal' }} />
              <Stack.Screen name="RateTrade" component={RateTradeScreen} options={{ title: t('trades:rate.title') }} />
              <Stack.Screen name="Report" component={ReportScreen} options={{ title: t('safety:report.title'), presentation: 'modal' }} />
              <Stack.Screen name="BlockedUsers" component={BlockedUsersScreen} options={{ title: t('safety:block.listTitle') }} />
              <Stack.Screen name="WantForm" component={WantFormScreen} options={{ title: t('wishlist:form.addTitle') }} />
              <Stack.Screen name="Badges" component={BadgesScreen} options={{ title: t('badges:listTitle') }} />
              <Stack.Screen name="BadgeDetail" component={BadgeDetailScreen} options={{ title: t('badges:detailTitle') }} />
              <Stack.Screen name="GroupDetail" component={GroupDetailScreen} options={{ title: '' }} />
              <Stack.Screen name="GroupForm" component={GroupFormScreen} options={{ title: t('groups:form.newTitle'), presentation: 'modal' }} />
              <Stack.Screen name="GroupMembers" component={GroupMembersScreen} options={{ title: t('groups:members.title') }} />
              <Stack.Screen name="EventDetail" component={EventDetailScreen} options={{ title: t('events:detail.title') }} />
              <Stack.Screen name="EventForm" component={EventFormScreen} options={{ title: t('events:form.newTitle'), presentation: 'modal' }} />
              <Stack.Screen name="EventAttendees" component={EventAttendeesScreen} options={{ title: t('events:attendees.title') }} />
            </Stack.Group>
            <Stack.Group screenOptions={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}>
              <Stack.Screen name="BarcodeScanner" component={BarcodeScannerScreen} />
              <Stack.Screen name="PhotoCapture" component={PhotoCaptureScreen} />
              <Stack.Screen name="AvatarCapture" component={AvatarCaptureScreen} />
              <Stack.Screen name="PostPhotoCapture" component={PostPhotoCaptureScreen} />
              <Stack.Screen name="TradeProofCapture" component={TradeProofCaptureScreen} />
            </Stack.Group>
          </>
        ) : (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        )}
      </Stack.Navigator>
      {/* Pushes that arrive while the app is open (features/notifications/push.ts). */}
      {status === 'signedIn' ? <InAppBanner onOpen={openAppLink} /> : null}
    </View>
  );
}
