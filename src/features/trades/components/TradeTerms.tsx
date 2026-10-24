import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatCurrency } from '@shared/utils/format';
import { sideValue, termsProblems, type TradeItem } from '../api';
import { TradeItemRow } from './TradeItemRow';

export type TradeSide = 'give' | 'get';

export type TradeTermsProps = {
  youGive: TradeItem[];
  youGet: TradeItem[];
  partnerName: string;
  /**
   * Flag items that can't be traded any more or were edited since they were
   * offered. Only meaningful for the current terms of a proposed trade.
   */
  showProblems?: boolean;
  onPressItem?: (item: TradeItem, side: TradeSide) => void;
};

function SideValue({ items }: { items: TradeItem[] }) {
  const { t } = useTranslation('trades');
  const { total, hasUnknown } = sideValue(items);
  if (total === 0) return null;
  return (
    <Text variant="caption" color="secondary">
      {t(hasUnknown ? 'terms.worthAtLeast' : 'terms.worthAbout', { value: formatCurrency(total) })}
    </Text>
  );
}

function Side({ side, items, partnerName, showProblems, onPressItem }: { side: TradeSide; items: TradeItem[] } & Omit<TradeTermsProps, 'youGive' | 'youGet'>) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const title = t(side === 'give' ? 'terms.youGive' : 'terms.youGet');
  const direction = t(side === 'give' ? 'terms.toPartner' : 'terms.fromPartner', { name: partnerName });

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={t('terms.sideHeaderA11y', { side: title, direction, items: t('terms.items', { count: items.length }) })}
        style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm }}>
        <Text variant="title">{title}</Text>
        <Text color="secondary" style={{ flex: 1 }} numberOfLines={1}>
          {direction}
        </Text>
        <View style={{ alignItems: 'flex-end' }}>
          <Text variant="caption" color="secondary">
            {t('terms.items', { count: items.length })}
          </Text>
          <SideValue items={items} />
        </View>
      </View>
      {items.map(item => (
        <TradeItemRow
          key={item.id}
          item={item}
          showProblems={showProblems}
          onPress={onPressItem ? () => onPressItem(item, side) : undefined}
        />
      ))}
    </View>
  );
}

/**
 * The two sides of a set of trade terms — what you give and what you get —
 * shown the same way everywhere (offer, counteroffer, history, review before
 * sending), so a trade always reads the same. Notices above the items point
 * out anything that would stop or should give pause before accepting.
 */
export function TradeTerms({ youGive, youGet, partnerName, showProblems = false, onPressItem }: TradeTermsProps) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const { unavailable, changed } = termsProblems([...youGive, ...youGet]);

  return (
    <Card style={{ gap: theme.spacing.lg }}>
      {showProblems && unavailable.length ? (
        <Text color="danger" accessibilityRole="alert">
          {t('terms.unavailableNotice', { count: unavailable.length })}
        </Text>
      ) : null}
      {showProblems && changed.length ? (
        <Text style={{ color: theme.colors.warning }} accessibilityRole="alert">
          {t('terms.changedNotice', { count: changed.length })}
        </Text>
      ) : null}
      <Side side="give" items={youGive} partnerName={partnerName} showProblems={showProblems} onPressItem={onPressItem} />
      <View style={{ height: 1, backgroundColor: theme.colors.border }} />
      <Side side="get" items={youGet} partnerName={partnerName} showProblems={showProblems} onPressItem={onPressItem} />
    </Card>
  );
}
