import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button, Chip, InfiniteList, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useFeed, type FeedScope } from '../api';
import { PostCard } from '../components/PostCard';
import { PostSkeleton } from '../components/PostSkeleton';
import { NotificationBell } from '@features/notifications/components/NotificationBell';

/** The Feed tab: posts from people you follow (and yours), or from everyone. */
export function FeedScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('feed');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [scope, setScope] = useState<FeedScope>('following');
  const feed = useFeed(scope);

  const header = (
    <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {t('title')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('findCollectors')} hitSlop={theme.spacing.md} onPress={() => navigation.navigate('UserSearch')}>
            <Text color="brand" style={{ fontWeight: theme.typography.weights.bold }}>
              {t('findCollectors')}
            </Text>
          </Pressable>
          <NotificationBell onPress={() => navigation.navigate('Notifications')} />
        </View>
      </View>
      <Button label={t('composer.newPost')} onPress={() => navigation.navigate('PostComposer')} />
      <View style={{ flexDirection: 'row', gap: theme.spacing.xs }} accessibilityRole="radiogroup" accessibilityLabel={t('scope.label')}>
        <Chip label={t('scope.following')} selected={scope === 'following'} onPress={() => setScope('following')} />
        <Chip label={t('scope.everyone')} selected={scope === 'everyone'} onPress={() => setScope('everyone')} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: theme.colors.background }}>
      <InfiniteList
        // A fresh list per scope, so scroll position and "load more" don't carry over.
        key={scope}
        query={feed}
        contentContainerStyle={{ padding: theme.spacing.lg }}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: theme.spacing.md }} />}
        renderItem={({ item }) => <PostCard post={item} onOpen={() => navigation.navigate('PostDetail', { postId: item.id })} />}
        skeleton={<PostSkeleton label={t('loading')} />}
        empty={
          scope === 'following'
            ? {
                title: t('empty.followingTitle'),
                message: t('empty.followingMessage'),
                actionLabel: t('empty.followingAction'),
                onAction: () => setScope('everyone'),
              }
            : { title: t('empty.everyoneTitle'), message: t('empty.everyoneMessage') }
        }
      />
    </View>
  );
}
