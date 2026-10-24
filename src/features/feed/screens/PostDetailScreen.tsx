import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, Button, ErrorState, InfiniteList, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { formatRelativeTime } from '@shared/utils/format';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useAuthStore } from '@features/auth/store';
import { useAddComment, useComments, useDeleteComment, usePost, type Comment } from '../api';
import { PostCard } from '../components/PostCard';
import { PostSkeleton } from '../components/PostSkeleton';

type Props = NativeStackScreenProps<RootStackParamList, 'PostDetail'>;

const isNotFound = (error: unknown) => (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';

type CommentRowProps = {
  comment: Comment;
  onOpenAuthor: () => void;
  /** Set when the user may delete it (their comment, or any on their post). */
  onDelete?: () => void;
  /** Set for other people's comments. */
  onReport?: () => void;
};

function CommentRow({ comment, onOpenAuthor, onDelete, onReport }: CommentRowProps) {
  const theme = useTheme();
  const { t } = useTranslation(['feed', 'safety', 'common']);
  const name = comment.author.displayName;
  const actions = [
    { name: 'activate', label: t('post.openAuthor', { name }) },
    ...(onDelete ? [{ name: 'delete', label: t('comment.delete') }] : []),
    ...(onReport ? [{ name: 'report', label: t('safety:menu.reportComment') }] : []),
  ];
  // Long-press: straight to the one thing you can do, or a choice when both apply
  // (someone else's comment on your post: delete it, or report it).
  const onLongPress =
    onDelete && onReport
      ? () =>
          Alert.alert(t('safety:menu.more'), undefined, [
            { text: t('comment.delete'), style: 'destructive', onPress: onDelete },
            { text: t('safety:menu.reportComment'), onPress: onReport },
            { text: t('common:actions.cancel'), style: 'cancel' },
          ])
      : (onDelete ?? onReport);
  return (
    <Pressable
      onLongPress={onLongPress}
      disabled={!onLongPress}
      style={{ flexDirection: 'row', gap: theme.spacing.sm, paddingVertical: theme.spacing.sm }}
      accessible
      accessibilityLabel={t('detail.commentA11y', { name, time: formatRelativeTime(comment.createdAt, { long: true }), text: comment.text })}
      accessibilityHint={onDelete ? t('comment.deleteHint') : undefined}
      accessibilityActions={actions}
      onAccessibilityAction={e => {
        if (e.nativeEvent.actionName === 'activate') onOpenAuthor();
        if (e.nativeEvent.actionName === 'delete') onDelete?.();
        if (e.nativeEvent.actionName === 'report') onReport?.();
      }}>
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
    </Pressable>
  );
}

function CommentComposer({ postId }: { postId: string }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('feed');
  const online = useIsOnline();
  const addComment = useAddComment(postId);
  const [text, setText] = useState('');
  const trimmed = text.trim();

  const send = () => addComment.mutate(trimmed, { onSuccess: () => setText('') });

  return (
    <View
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.md,
        paddingBottom: insets.bottom + theme.spacing.md,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
      }}>
      {!online ? (
        <Text variant="caption" color="secondary">
          {t('comment.offline')}
        </Text>
      ) : null}
      {addComment.isError ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {apiErrorMessage(addComment.error)}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.sm }}>
        <TextInput
          accessibilityLabel={t('comment.label')}
          placeholder={t('comment.placeholder')}
          placeholderTextColor={theme.colors.textSecondary}
          value={text}
          onChangeText={setText}
          editable={online && !addComment.isPending}
          multiline
          maxLength={1000}
          style={{
            flex: 1,
            maxHeight: 120,
            borderWidth: 1,
            borderColor: theme.colors.border,
            borderRadius: theme.radii.md,
            paddingVertical: theme.spacing.sm,
            paddingHorizontal: theme.spacing.md,
            color: theme.colors.textPrimary,
            backgroundColor: theme.colors.background,
          }}
        />
        <Button label={t('comment.send')} onPress={send} loading={addComment.isPending} disabled={!online || !trimmed} />
      </View>
    </View>
  );
}

/** A post with its comments (oldest first) and a box to add one. */
export function PostDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['feed', 'common', 'safety']);
  const { postId } = route.params;
  const myId = useAuthStore(s => s.user?.id);
  const online = useIsOnline();
  const post = usePost(postId);
  const comments = useComments(postId);
  const deleteComment = useDeleteComment(postId);

  if (post.isError && !post.data) {
    return isNotFound(post.error) ? (
      <ErrorState message={t('detail.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(post.error)} onRetry={() => void post.refetch()} />
    );
  }

  const canDelete = (comment: Comment) => comment.author.id === myId || post.data?.author.id === myId;
  const confirmDelete = (comment: Comment) => {
    if (!online) {
      Alert.alert(t('actions.offline'));
      return;
    }
    Alert.alert(t('comment.deleteTitle'), comment.text, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('common:actions.delete'),
        style: 'destructive',
        onPress: () => deleteComment.mutate(comment.id, { onError: () => Alert.alert(t('actions.deleteFailed')) }),
      },
    ]);
  };

  const header = (
    <View style={{ gap: theme.spacing.lg, marginBottom: theme.spacing.sm }}>
      {post.data ? <PostCard post={post.data} onDeleted={() => navigation.goBack()} /> : <PostSkeleton count={1} label={t('loading')} />}
      <Text variant="title" accessibilityRole="header">
        {t('detail.comments')}
      </Text>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={88}>
      <InfiniteList
        query={comments}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: theme.spacing.lg }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <CommentRow
            comment={item}
            onOpenAuthor={() => navigation.push('UserProfile', { userId: item.author.id })}
            onDelete={canDelete(item) ? () => confirmDelete(item) : undefined}
            onReport={
              item.author.id === myId
                ? undefined
                : () =>
                    navigation.navigate('Report', {
                      targetType: 'comment',
                      targetId: item.id,
                      subject: t('safety:subject.comment', { name: item.author.displayName }),
                      user: { id: item.author.id, name: item.author.displayName },
                    })
            }
          />
        )}
        empty={{ title: t('detail.noComments') }}
      />
      <CommentComposer postId={postId} />
    </KeyboardAvoidingView>
  );
}
