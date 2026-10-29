import React from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatRelativeTime } from '@shared/utils/format';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useAuthStore } from '@features/auth/store';
import { conditionLabel } from '@features/collection/conditionGrades';
import { Thumbnail } from '@features/collection/components/Thumbnail';
import { useDeletePost, type Post } from '../api';
import { ReactionBar } from './ReactionBar';

type Props = {
  post: Post;
  /** In a list: tapping the post opens it. On the post's own screen there's nothing to open. */
  onOpen?: () => void;
  /** After the author deleted it (e.g. close the post's screen). */
  onDeleted?: () => void;
  /** "in <group>" under the author for group posts; off inside that group. */
  showGroup?: boolean;
};

/** A post: author, text, photo, the item it's about, and its reactions/comments. */
export function PostCard({ post, onOpen, onDeleted, showGroup = true }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['feed', 'common', 'safety', 'groups']);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const myId = useAuthStore(s => s.user?.id);
  const isMine = post.author.id === myId;
  const name = post.author.displayName;

  const online = useIsOnline();
  const deletePost = useDeletePost();

  const openItem = (itemId: string) => (isMine ? navigation.push('ItemDetail', { itemId }) : navigation.push('PublicItem', { itemId }));
  const confirmDelete = () => {
    if (!online) {
      Alert.alert(t('actions.offline'));
      return;
    }
    Alert.alert(t('actions.deletePostTitle'), t('actions.deletePostBody'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('common:actions.delete'),
        style: 'destructive',
        onPress: () => deletePost.mutate(post, { onSuccess: onDeleted, onError: () => Alert.alert(t('actions.deleteFailed')) }),
      },
    ]);
  };
  // Your post: delete it. Someone else's: report it.
  const report = () =>
    navigation.navigate('Report', {
      targetType: 'post',
      targetId: post.id,
      subject: t('safety:subject.post', { name }),
      user: { id: post.author.id, name },
    });
  const showMore = () =>
    Alert.alert(t('actions.more'), undefined, [
      isMine
        ? { text: t('actions.deletePost'), style: 'destructive', onPress: confirmDelete }
        : { text: t('safety:menu.reportPost'), onPress: report },
      { text: t('common:actions.cancel'), style: 'cancel' },
    ]);

  return (
    <Card style={{ gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('post.openAuthor', { name })}
          accessibilityHint={formatRelativeTime(post.createdAt, { long: true })}
          onPress={() => navigation.push('UserProfile', { userId: post.author.id })}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Avatar uri={post.author.avatarUrl} name={name} />
          <Text style={{ flex: 1, fontWeight: theme.typography.weights.bold }} numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" color="secondary">
            {formatRelativeTime(post.createdAt)}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('actions.more')} onPress={showMore} hitSlop={theme.spacing.md} disabled={deletePost.isPending}>
          <Text variant="title" color="secondary" style={{ paddingHorizontal: theme.spacing.xs }}>
            ⋯
          </Text>
        </Pressable>
      </View>

      {post.group && showGroup ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('groups:post.inGroupA11y', { name: post.group.name })}
          onPress={() => navigation.push('GroupDetail', { groupId: post.group!.id })}
          hitSlop={4}
          style={{ marginTop: -theme.spacing.sm }}>
          <Text variant="caption" color="brand">
            {t('groups:post.inGroup', { name: post.group.name })}
          </Text>
        </Pressable>
      ) : null}

      {post.text ? (
        <Pressable disabled={!onOpen} onPress={onOpen} accessibilityRole={onOpen ? 'button' : 'text'}>
          <Text>{post.text}</Text>
        </Pressable>
      ) : null}

      {post.photo ? (
        <Pressable disabled={!onOpen} onPress={onOpen}>
          <Image
            source={{ uri: post.photo.url }}
            accessibilityLabel={t('post.photo', { name })}
            style={{ width: '100%', aspectRatio: 1, borderRadius: theme.radii.md, backgroundColor: theme.colors.border }}
          />
          {post.photo.moderationStatus !== 'approved' ? (
            <View style={{ position: 'absolute', top: theme.spacing.sm, left: theme.spacing.sm, right: theme.spacing.sm }}>
              <Badge label={t('post.photoPending')} tone="warning" style={{ backgroundColor: theme.colors.surface }} />
            </View>
          ) : null}
        </Pressable>
      ) : null}

      {post.item ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('post.linkedItem', { title: post.item.title })}
          onPress={() => openItem(post.item!.id)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.md,
            padding: theme.spacing.sm,
            borderRadius: theme.radii.md,
            borderWidth: 1,
            borderColor: theme.colors.border,
            opacity: pressed ? 0.85 : 1,
          })}>
          <Thumbnail uri={post.item.photoUrl} label={post.item.title} size={48} />
          <View style={{ flex: 1, gap: theme.spacing.xxs }}>
            <Text style={{ fontWeight: theme.typography.weights.medium }} numberOfLines={2}>
              {post.item.title}
            </Text>
            {post.item.conditionGrade ? (
              <Text variant="caption" color="secondary">
                {conditionLabel(post.item.conditionGrade)}
              </Text>
            ) : null}
          </View>
          <Text color="secondary">›</Text>
        </Pressable>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <View style={{ flex: 1 }}>
          <ReactionBar post={post} />
        </View>
        <Pressable
          disabled={!onOpen}
          onPress={onOpen}
          accessibilityRole={onOpen ? 'button' : 'text'}
          accessibilityLabel={t('post.comments', { count: post.commentCount })}
          hitSlop={theme.spacing.sm}>
          <Text variant="caption" color="secondary">
            {t('post.comments', { count: post.commentCount })}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}
