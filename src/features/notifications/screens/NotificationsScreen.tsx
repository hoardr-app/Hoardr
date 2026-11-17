import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLinkTo } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, InfiniteList, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatRelativeTime } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { pathFromAppLink } from '@app/navigation/appLinks';
import { REACTION_EMOJI } from '@features/feed/api';
import { useBadgeText } from '@features/badges/components/BadgeTile';
import { useMarkRead, useNotifications, type Notification } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'Notifications'>;

/** The sentence for a notification, built here (not by the server) so it's translated. */
function useSentence() {
  const { t } = useTranslation('notifications');
  const badgeText = useBadgeText();
  return (n: Notification) => {
    const name = n.actor.displayName;
    switch (n.type) {
      case 'post_reaction':
        return t('postReaction', { name, emoji: n.reaction ? REACTION_EMOJI[n.reaction] : '' });
      case 'post_comment':
        return t('postComment', { name });
      case 'new_follower':
        return t('newFollower', { name });
      case 'trade_offer_received':
        return t('tradeOfferReceived', { name });
      case 'trade_countered':
        return t('tradeCountered', { name });
      case 'trade_accepted':
        return t('tradeAccepted', { name });
      case 'trade_declined':
        return t('tradeDeclined', { name });
      case 'trade_withdrawn':
        return t('tradeWithdrawn', { name });
      case 'trade_expired':
        return t('tradeExpired', { name });
      case 'trade_confirmed':
        return t('tradeConfirmed', { name });
      case 'trade_completed':
        return t('tradeCompleted', { name });
      case 'trade_cancelled':
        return t('tradeCancelled', { name });
      case 'trade_rated':
        return t('tradeRated', { name, score: n.rating ?? '' });
      case 'match_found':
        return t('matchFound', { name });
      case 'badge_earned':
        // The badge's name in this app's language when it's one we know; the server's otherwise.
        return t('badgeEarned', { badge: badgeText.name({ id: n.badgeId ?? '', name: n.preview ?? '' }) });
      case 'event_created':
        return t('eventCreated', { name });
      case 'event_reminder':
        return t('eventReminder');
      default:
        return t('other', { name });
    }
  };
}

// Types whose `preview` is worth quoting: a comment, an offer's / counter's
// message, a cancellation reason, a rating comment, the matching item's title,
// an event's title.
// (For reactions it's an excerpt of your own post — no need to repeat it.)
const QUOTED: ReadonlySet<Notification['type']> = new Set([
  'post_comment',
  'trade_offer_received',
  'trade_countered',
  'trade_cancelled',
  'trade_rated',
  'match_found',
  // The event's title.
  'event_created',
  'event_reminder',
]);

function NotificationRow({ notification, unread, onPress }: { notification: Notification; unread: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('notifications');
  const sentence = useSentence()(notification);
  const quote = QUOTED.has(notification.type) && notification.preview ? t('quote', { text: notification.preview }) : null;
  const label = [unread ? t('unread') : null, sentence, quote, formatRelativeTime(notification.createdAt, { long: true })].filter(Boolean).join('. ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: theme.spacing.md,
        padding: theme.spacing.md,
        borderRadius: theme.radii.md,
        backgroundColor: unread ? theme.colors.surface : 'transparent',
        opacity: pressed ? 0.85 : 1,
      })}>
      <Avatar uri={notification.actor.avatarUrl} name={notification.actor.displayName} />
      <View style={{ flex: 1, gap: theme.spacing.xxs }}>
        <Text style={unread ? { fontWeight: theme.typography.weights.bold } : undefined}>{sentence}</Text>
        {quote ? (
          <Text color="secondary" numberOfLines={2}>
            {quote}
          </Text>
        ) : null}
        <Text variant="caption" color="secondary">
          {formatRelativeTime(notification.createdAt)}
        </Text>
      </View>
      {unread ? <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: theme.spacing.xs, backgroundColor: theme.colors.brand }} /> : null}
    </Pressable>
  );
}

/**
 * The inbox. Opening it marks everything read (the badge clears), but what
 * was new stays highlighted while you're looking at it, until you tap it or
 * "Mark all read". Tapping one opens what it's about (its app link).
 */
export function NotificationsScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('notifications');
  const linkTo = useLinkTo();
  const list = useNotifications();
  const markRead = useMarkRead();
  const [highlighted, setHighlighted] = useState<Set<string> | null>(null);
  const markedOnOpen = useRef(false);

  // Once the first page is in: remember what was unread, then mark it all read.
  const unreadOnOpen = list.items.filter(n => !n.readAt).map(n => n.id);
  useEffect(() => {
    if (markedOnOpen.current || list.isPending || list.isError) return;
    markedOnOpen.current = true;
    setHighlighted(new Set(unreadOnOpen));
    if (unreadOnOpen.length) markRead.mutate(undefined);
  }, [list.isPending, list.isError, unreadOnOpen, markRead]);

  // Asking explicitly (or opening one) ends the "what was new" highlight too.
  const unhighlight = useCallback(
    (id?: string) =>
      setHighlighted(current => {
        if (!current || !id) return new Set();
        const next = new Set(current);
        next.delete(id);
        return next;
      }),
    [],
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('markAllRead')}
          hitSlop={theme.spacing.md}
          onPress={() => {
            unhighlight();
            markRead.mutate(undefined);
          }}>
          <Text color="brand" style={{ fontWeight: theme.typography.weights.bold }}>
            {t('markAllRead')}
          </Text>
        </Pressable>
      ),
    });
  }, [navigation, markRead, unhighlight, t, theme]);

  const open = (n: Notification) => {
    unhighlight(n.id);
    if (!n.readAt) markRead.mutate([n.id]);
    const path = pathFromAppLink(n.link);
    if (path) linkTo(path);
  };

  return (
    <InfiniteList
      query={list}
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.md, gap: theme.spacing.xs }}
      renderItem={({ item }) => (
        <NotificationRow notification={item} unread={!item.readAt || (highlighted?.has(item.id) ?? false)} onPress={() => open(item)} />
      )}
      skeleton={
        <View style={{ gap: theme.spacing.md, padding: theme.spacing.md }} accessibilityLabel={t('loading')}>
          {[0, 1, 2].map(i => (
            <View key={i} style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }}>
              <Skeleton width={40} height={40} radius={20} />
              <Skeleton width="70%" />
            </View>
          ))}
        </View>
      }
      empty={{ title: t('emptyTitle'), message: t('emptyMessage') }}
    />
  );
}
