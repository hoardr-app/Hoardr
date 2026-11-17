import React, { useLayoutEffect } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorCode, apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { PostCard } from '@features/feed/components/PostCard';
import { useDeleteGroup, useGroup, useGroupPosts, useSetMembership, type Group } from '../api';
import { GroupEvents } from '../components/GroupEvents';

type Props = NativeStackScreenProps<RootStackParamList, 'GroupDetail'>;

function MembershipAction({ group }: { group: Group }) {
  const theme = useTheme();
  const { t } = useTranslation(['groups', 'common']);
  const online = useIsOnline();
  const setMembership = useSetMembership();

  if (group.myRole === 'owner') {
    return (
      <Text color="secondary" style={{ textAlign: 'center' }}>
        {t('detail.youOwn')}
      </Text>
    );
  }
  const join = () => setMembership.mutate({ group, join: true }, { onError: () => Alert.alert(t('detail.joinFailed')) });
  const leave = () =>
    Alert.alert(t('detail.leaveTitle', { name: group.name }), t('detail.leaveBody'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('detail.leave'),
        style: 'destructive',
        onPress: () => setMembership.mutate({ group, join: false }, { onError: () => Alert.alert(t('detail.leaveFailed')) }),
      },
    ]);

  return (
    <View style={{ gap: theme.spacing.xs }}>
      {group.myRole ? (
        <Button label={t('detail.leave')} variant="secondary" disabled={!online || setMembership.isPending} onPress={leave} />
      ) : (
        <Button
          label={t('detail.join')}
          accessibilityLabel={t('detail.joinA11y', { name: group.name })}
          disabled={!online || setMembership.isPending}
          onPress={join}
        />
      )}
      {!online ? (
        <Text variant="caption" color="secondary" style={{ textAlign: 'center' }}>
          {t('detail.offline')}
        </Text>
      ) : null}
    </View>
  );
}

/** A group: what it is, who's in it, joining / leaving, its events and its posts. */
export function GroupDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['groups', 'safety', 'common']);
  const { groupId } = route.params;
  const group = useGroup(groupId);
  const posts = useGroupPosts(groupId);
  const deleteGroup = useDeleteGroup();
  const online = useIsOnline();
  const data = group.data;

  useLayoutEffect(() => {
    if (!data) return;
    const confirmDelete = () =>
      Alert.alert(t('menu.deleteTitle', { name: data.name }), t('menu.deleteBody'), [
        { text: t('common:actions.cancel'), style: 'cancel' },
        {
          text: t('common:actions.delete'),
          style: 'destructive',
          onPress: () =>
            deleteGroup.mutate(data.id, { onSuccess: () => navigation.goBack(), onError: () => Alert.alert(t('menu.deleteFailed')) }),
        },
      ]);
    const report = () =>
      navigation.navigate('Report', { targetType: 'group', targetId: data.id, subject: data.name, user: { id: data.owner.id, name: data.owner.displayName } });
    navigation.setOptions({
      title: data.name,
      headerRight: () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('safety:menu.more')}
          hitSlop={theme.spacing.md}
          onPress={() =>
            Alert.alert(
              data.name,
              undefined,
              data.myRole === 'owner'
                ? [
                    { text: t('menu.edit'), onPress: () => navigation.navigate('GroupForm', { groupId: data.id }) },
                    { text: t('menu.delete'), style: 'destructive', onPress: confirmDelete },
                    { text: t('common:actions.cancel'), style: 'cancel' },
                  ]
                : [
                    { text: t('menu.report'), onPress: report },
                    { text: t('common:actions.cancel'), style: 'cancel' },
                  ],
            )
          }>
          <Text variant="title" color="secondary">
            ⋯
          </Text>
        </Pressable>
      ),
    });
  }, [navigation, data, t, theme, deleteGroup]);

  if (group.isError && !data) {
    return apiErrorCode(group.error) === 'not_found' ? (
      <ErrorState message={t('detail.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(group.error)} onRetry={() => void group.refetch()} />
    );
  }

  const isMember = Boolean(data?.myRole);
  const refresh = () => void Promise.all([group.refetch(), posts.refetch()]);

  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.xl }}
      refreshControl={<RefreshControl refreshing={group.isRefetching} onRefresh={refresh} />}>
      {data ? (
        <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
          <Avatar uri={null} name={data.name} size="xl" />
          <Text variant="heading" accessibilityRole="header" style={{ textAlign: 'center' }}>
            {data.name}
          </Text>
          {data.description ? (
            <Text color="secondary" style={{ textAlign: 'center' }}>
              {data.description}
            </Text>
          ) : null}
          <Pressable accessibilityRole="link" onPress={() => navigation.push('UserProfile', { userId: data.owner.id })} hitSlop={4}>
            <Text variant="caption" color="secondary">
              {t('detail.ownedBy', { name: data.owner.displayName })}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('detail.membersA11y', { count: data.memberCount })}
            onPress={() => navigation.push('GroupMembers', { groupId: data.id })}
            hitSlop={4}>
            <Text color="brand" style={{ fontWeight: theme.typography.weights.bold }}>
              {t('row.members', { count: data.memberCount })}
            </Text>
          </Pressable>
          <View style={{ alignSelf: 'stretch' }}>
            <MembershipAction group={data} />
          </View>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: theme.spacing.md }} accessibilityLabel={t('detail.loading')}>
          <Skeleton width={96} height={96} radius={48} />
          <Skeleton width="50%" height={24} />
          <Skeleton width="70%" />
        </View>
      )}

      {data ? <GroupEvents group={data} /> : null}

      <View style={{ gap: theme.spacing.md }}>
        <Text variant="title" accessibilityRole="header">
          {t('detail.posts')}
        </Text>
        {data && isMember ? (
          <Button label={t('detail.newPost')} variant="secondary" disabled={!online} onPress={() => navigation.navigate('PostComposer', { groupId: data.id })} />
        ) : data ? (
          <Text variant="caption" color="secondary">
            {t('detail.joinToPost')}
          </Text>
        ) : null}
        {posts.isError && !posts.data ? (
          <Card>
            <Text color="danger">{apiErrorMessage(posts.error)}</Text>
          </Card>
        ) : posts.isPending ? (
          <Skeleton height={96} />
        ) : posts.items.length ? (
          posts.items.map(post => (
            <PostCard key={post.id} post={post} showGroup={false} onOpen={() => navigation.push('PostDetail', { postId: post.id })} />
          ))
        ) : (
          <Text color="secondary">{isMember ? t('detail.noPostsMember') : t('detail.noPosts')}</Text>
        )}
        {posts.hasNextPage ? (
          <Button label={t('detail.showMorePosts')} variant="secondary" loading={posts.isFetchingNextPage} onPress={() => void posts.fetchNextPage()} />
        ) : null}
      </View>
    </ScrollView>
  );
}
