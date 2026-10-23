import React from 'react';
import { Pressable, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, ErrorState, InfiniteList, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { formatRelativeTime } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useComments, usePost, type Comment } from '../api';
import { PostCard } from '../components/PostCard';
import { PostSkeleton } from '../components/PostSkeleton';

type Props = NativeStackScreenProps<RootStackParamList, 'PostDetail'>;

const isNotFound = (error: unknown) => (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';

function CommentRow({ comment, onOpenAuthor }: { comment: Comment; onOpenAuthor: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('feed');
  const name = comment.author.displayName;
  return (
    <View
      style={{ flexDirection: 'row', gap: theme.spacing.sm, paddingVertical: theme.spacing.sm }}
      accessible
      accessibilityLabel={t('detail.commentA11y', { name, time: formatRelativeTime(comment.createdAt, { long: true }), text: comment.text })}
      accessibilityActions={[{ name: 'activate', label: t('post.openAuthor', { name }) }]}
      onAccessibilityAction={e => e.nativeEvent.actionName === 'activate' && onOpenAuthor()}>
      <Pressable onPress={onOpenAuthor}>
        <Avatar uri={comment.author.avatarUrl} name={name} size="sm" />
      </Pressable>
      <View style={{ flex: 1, gap: theme.spacing.xxs }}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'baseline' }}>
          <Text onPress={onOpenAuthor} style={{ fontWeight: theme.typography.weights.bold }}>
            {name}
          </Text>
          <Text variant="caption" color="secondary">
            {formatRelativeTime(comment.createdAt)}
          </Text>
        </View>
        <Text>{comment.text}</Text>
      </View>
    </View>
  );
}

/** A post with its comments (oldest first). Writing comments and reacting come with Phase B5. */
export function PostDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('feed');
  const { postId } = route.params;
  const post = usePost(postId);
  const comments = useComments(postId);

  if (post.isError && !post.data) {
    return isNotFound(post.error) ? (
      <ErrorState message={t('detail.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(post.error)} onRetry={() => void post.refetch()} />
    );
  }

  const header = (
    <View style={{ gap: theme.spacing.lg, marginBottom: theme.spacing.sm }}>
      {post.data ? <PostCard post={post.data} /> : <PostSkeleton count={1} label={t('loading')} />}
      <Text variant="title" accessibilityRole="header">
        {t('detail.comments')}
      </Text>
    </View>
  );

  return (
    <InfiniteList
      query={comments}
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg }}
      ListHeaderComponent={header}
      renderItem={({ item }) => <CommentRow comment={item} onOpenAuthor={() => navigation.push('UserProfile', { userId: item.author.id })} />}
      empty={{ title: t('detail.noComments') }}
    />
  );
}
