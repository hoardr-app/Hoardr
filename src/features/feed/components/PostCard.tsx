import React from 'react';
import { Image, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatRelativeTime } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useAuthStore } from '@features/auth/store';
import { conditionLabel } from '@features/collection/conditionGrades';
import { Thumbnail } from '@features/collection/components/Thumbnail';
import { REACTION_EMOJI, REACTION_TYPES, type Post } from '../api';

type Props = {
  post: Post;
  /** In a list: tapping the post opens it. On the post's own screen there's nothing to open. */
  onOpen?: () => void;
};

/** A post: author, text, photo, the item it's about, and its reactions/comments. */
export function PostCard({ post, onOpen }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('feed');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const myId = useAuthStore(s => s.user?.id);
  const isMine = post.author.id === myId;
  const name = post.author.displayName;

  const openItem = (itemId: string) => (isMine ? navigation.push('ItemDetail', { itemId }) : navigation.push('PublicItem', { itemId }));
  const reactions = REACTION_TYPES.filter(type => post.reactionCounts[type] > 0);
  const reactionTotal = REACTION_TYPES.reduce((sum, type) => sum + post.reactionCounts[type], 0);

  return (
    <Card style={{ gap: theme.spacing.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('post.openAuthor', { name })}
        accessibilityHint={formatRelativeTime(post.createdAt, { long: true })}
        onPress={() => navigation.push('UserProfile', { userId: post.author.id })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Avatar uri={post.author.avatarUrl} name={name} />
        <Text style={{ flex: 1, fontWeight: theme.typography.weights.bold }} numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" color="secondary">
          {formatRelativeTime(post.createdAt)}
        </Text>
      </Pressable>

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
        <View
          style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}
          accessible
          accessibilityLabel={reactionTotal ? t('post.reactionsA11y', { count: reactionTotal }) : undefined}>
          {reactions.map(type => (
            <Text key={type} variant="caption" color={post.myReaction === type ? 'brand' : 'secondary'}>
              {t('post.reactionCount', { emoji: REACTION_EMOJI[type], count: post.reactionCounts[type] })}
            </Text>
          ))}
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
