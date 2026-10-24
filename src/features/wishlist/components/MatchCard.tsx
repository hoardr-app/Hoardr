import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Card, StarRating, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { TradeItemRow } from '@features/trades/components/TradeItemRow';
import type { TradeItem } from '@features/trades/api';
import type { Match, MatchedItem } from '../api';

type Props = {
  match: Match;
  onOpenProfile: () => void;
  /** `mine`: one of your items (from their wants), otherwise theirs. */
  onOpenItem: (item: TradeItem, mine: boolean) => void;
  /** Bottom of the card (C5: "Propose trade"). */
  footer?: React.ReactNode;
};

function MatchedItemRow({ matched, explanation, onPress }: { matched: MatchedItem; explanation: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xxs }}>
      <TradeItemRow item={matched.item} onPress={onPress} />
      <Text variant="caption" color="secondary" style={{ marginLeft: 48 + theme.spacing.md }}>
        {explanation}
      </Text>
    </View>
  );
}

/**
 * One direct trade opportunity: who, how much you can trust them, what they
 * have that you want and what they want of yours — each item with the want
 * it matched, so a fuzzy title match is visibly a "similar" one.
 */
export function MatchCard({ match, onOpenProfile, onOpenItem, footer }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  const { user } = match;
  // Fuzzy title matches say so; exact (catalog or identical title) ones don't need to.
  const explainYours = (m: MatchedItem) =>
    m.matchKind === 'catalog' || m.similarity >= 1 ? t('matches.onYourList', { want: m.wantTitle }) : t('matches.similarToYours', { want: m.wantTitle });

  return (
    <Card style={{ gap: theme.spacing.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('matches.openProfile', { name: user.displayName })}
        onPress={onOpenProfile}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, opacity: pressed ? 0.85 : 1 })}>
        <Avatar uri={user.avatarUrl} name={user.displayName} />
        <View style={{ flex: 1, gap: theme.spacing.xxs }}>
          <Text variant="title" numberOfLines={1}>
            {user.displayName}
          </Text>
          <StarRating value={user.ratingAverage} count={user.ratingCount} />
        </View>
        {match.isMutual ? <Badge label={t('matches.mutual')} tone="success" /> : null}
      </Pressable>

      {match.theyHave.length ? (
        <View style={{ gap: theme.spacing.xs }}>
          <Text style={{ fontWeight: theme.typography.weights.bold }} accessibilityRole="header">
            {t('matches.theyHave', { count: match.theyHave.length })}
          </Text>
          {match.theyHave.map(m => (
            <MatchedItemRow key={m.item.id} matched={m} explanation={explainYours(m)} onPress={() => onOpenItem(m.item, false)} />
          ))}
        </View>
      ) : null}

      {match.youHave.length ? (
        <View style={{ gap: theme.spacing.xs }}>
          <Text style={{ fontWeight: theme.typography.weights.bold }} accessibilityRole="header">
            {t('matches.youHave', { count: match.youHave.length })}
          </Text>
          {match.youHave.map(m => (
            <MatchedItemRow
              key={m.item.id}
              matched={m}
              explanation={t('matches.theirWant', { want: m.wantTitle })}
              onPress={() => onOpenItem(m.item, true)}
            />
          ))}
        </View>
      ) : null}

      {footer}
    </Card>
  );
}
