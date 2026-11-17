import React from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, Button, ErrorState, Skeleton, StarRating, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { CollectionRow } from '@features/collection/components/CollectionRow';
import { useUserPosts } from '@features/feed/api';
import { PostCard } from '@features/feed/components/PostCard';
import { useAuthStore } from '@features/auth/store';
import { useUserWishlist } from '@features/wishlist/api';
import { WantRow } from '@features/wishlist/components/WantRow';
import { ProfileBadges } from '@features/badges/components/ProfileBadges';
import { badgeKeys } from '@features/badges/api';
import { useTradeHistory, useUserCollections, useUserProfile, type FollowListKind } from '../api';
import { TradeHistoryCard } from './TradeHistoryCard';

type Props = {
  userId: string;
  /** Follow button, or "Edit profile" on your own. */
  action: React.ReactNode;
  /** Extra content under the action (own profile: sync banner). */
  children?: React.ReactNode;
  /** Bottom of the page (own profile: log out). */
  footer?: React.ReactNode;
};

const isNotFound = (error: unknown) => (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';

function Stat({ value, label, onPress, a11y }: { value: number; label: string; onPress?: () => void; a11y: string }) {
  const theme = useTheme();
  const { t } = useTranslation('profile');
  const content = (
    <View style={{ alignItems: 'center', minWidth: 72, paddingVertical: theme.spacing.xs }}>
      <Text variant="title">{value}</Text>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={a11y}>
        {content}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('header.statA11y', { value: a11y })} onPress={onPress} hitSlop={4}>
      {content}
    </Pressable>
  );
}

/**
 * A collector's profile: who they are, their public collections, and their
 * completed trades. The same view serves your own Profile tab and other users.
 */
export function ProfileView({ userId, action, children, footer }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['profile', 'feed', 'wishlist']);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const profile = useUserProfile(userId);
  const collections = useUserCollections(userId);
  const trades = useTradeHistory(userId);
  const posts = useUserPosts(userId);
  // Your own wishlist lives on the Discover tab; here it's what others want.
  const viewingSelf = useAuthStore(s => s.user?.id) === userId;
  const wants = useUserWishlist(userId, { enabled: !viewingSelf });
  const queryClient = useQueryClient();

  if (profile.isError && !profile.data) {
    return isNotFound(profile.error) ? (
      <ErrorState message={t('header.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(profile.error)} onRetry={() => void profile.refetch()} />
    );
  }

  const data = profile.data;
  const isMe = data?.isMe ?? false;
  const openFollowList = (kind: FollowListKind) => navigation.push('FollowList', { userId, kind });
  const refresh = () =>
    void Promise.all([
      profile.refetch(),
      collections.refetch(),
      posts.refetch(),
      trades.refetch(),
      queryClient.invalidateQueries({ queryKey: badgeKeys.user(userId) }),
      ...(viewingSelf ? [] : [wants.refetch()]),
    ]);

  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.xl }}
      refreshControl={<RefreshControl refreshing={profile.isRefetching} onRefresh={refresh} />}>
      {data ? (
        <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
          <Avatar uri={data.avatarUrl} name={data.displayName} size="xl" />
          <Text variant="heading" accessibilityRole="header" style={{ textAlign: 'center' }}>
            {data.displayName}
          </Text>
          {data.bio ? (
            <Text color="secondary" style={{ textAlign: 'center' }}>
              {data.bio}
            </Text>
          ) : null}
          {/* Trust before trading: how others rated them, and how much they've traded. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <StarRating value={data.ratingAverage} count={data.ratingCount} />
            <Text variant="caption" color="secondary">
              {t('header.trades', { count: data.completedTradeCount })}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: theme.spacing.lg }}>
            <Stat value={data.postCount} label={t('header.postsLabel')} a11y={t('header.posts', { count: data.postCount })} />
            <Stat
              value={data.followerCount}
              label={t('header.followersLabel')}
              a11y={t('header.followers', { count: data.followerCount })}
              onPress={() => openFollowList('followers')}
            />
            <Stat
              value={data.followingCount}
              label={t('header.followingLabel')}
              a11y={t('header.following', { count: data.followingCount })}
              onPress={() => openFollowList('following')}
            />
          </View>
          <View style={{ alignSelf: 'stretch' }}>{action}</View>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: theme.spacing.md }} accessibilityLabel={t('header.loading')}>
          <Skeleton width={96} height={96} radius={48} />
          <Skeleton width="50%" height={24} />
          <Skeleton width="70%" />
        </View>
      )}

      {children}

      {data ? <ProfileBadges userId={userId} isMe={isMe} /> : null}

      <View style={{ gap: theme.spacing.md }}>
        <Text variant="title" accessibilityRole="header">
          {t('feed:profile.posts')}
        </Text>
        {posts.isPending ? (
          <Skeleton height={96} />
        ) : posts.items.length ? (
          posts.items.map(post => <PostCard key={post.id} post={post} onOpen={() => navigation.push('PostDetail', { postId: post.id })} />)
        ) : (
          <Text color="secondary">{t('feed:profile.noPosts')}</Text>
        )}
        {posts.hasNextPage ? (
          <Button label={t('feed:profile.showMore')} variant="secondary" loading={posts.isFetchingNextPage} onPress={() => void posts.fetchNextPage()} />
        ) : null}
      </View>

      <View style={{ gap: theme.spacing.md }}>
        <Text variant="title" accessibilityRole="header">
          {t('sections.collections')}
        </Text>
        {collections.isPending ? (
          <Skeleton height={72} />
        ) : collections.data?.length ? (
          collections.data.map(collection => (
            <CollectionRow
              key={collection.id}
              collection={collection}
              onPress={() =>
                isMe
                  ? navigation.navigate('CollectionDetail', { collectionId: collection.id })
                  : navigation.push('PublicCollection', { collectionId: collection.id })
              }
            />
          ))
        ) : (
          <Text color="secondary">{isMe ? t('sections.noCollectionsMine') : t('sections.noCollections')}</Text>
        )}
      </View>

      {viewingSelf ? null : (
        <View style={{ gap: theme.spacing.md }}>
          <Text variant="title" accessibilityRole="header">
            {t('wishlist:profile.heading')}
          </Text>
          {wants.isPending ? (
            <Skeleton height={56} />
          ) : wants.isError && !wants.data ? (
            <Text color="danger">{apiErrorMessage(wants.error)}</Text>
          ) : wants.data?.length ? (
            wants.data.map(entry => <WantRow key={entry.id} entry={entry} variant="theirs" />)
          ) : (
            <Text color="secondary">{t('wishlist:profile.none')}</Text>
          )}
        </View>
      )}

      <View style={{ gap: theme.spacing.md }}>
        <Text variant="title" accessibilityRole="header">
          {t('sections.trades')}
        </Text>
        {trades.isPending ? (
          <Skeleton height={96} />
        ) : trades.items.length ? (
          trades.items.map(trade => (
            <TradeHistoryCard key={trade.id} trade={trade} onOpenPartner={() => navigation.push('UserProfile', { userId: trade.partner.id })} />
          ))
        ) : (
          <Text color="secondary">{t('sections.noTrades')}</Text>
        )}
        {trades.hasNextPage ? (
          <Button
            label={t('sections.showMoreTrades')}
            variant="secondary"
            loading={trades.isFetchingNextPage}
            onPress={() => void trades.fetchNextPage()}
          />
        ) : null}
      </View>

      {footer}
    </ScrollView>
  );
}
