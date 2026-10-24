import React from 'react';
import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Badge, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatCurrency } from '@shared/utils/format';
import { Thumbnail } from '@features/collection/components/Thumbnail';
import { conditionLabel } from '@features/collection/conditionGrades';
import type { TradeItem } from '../api';

export type TradeItemRowProps = {
  item: TradeItem;
  /** Opens the item (read-only view). */
  onPress?: () => void;
  /**
   * Makes the row a checkbox (item pickers): `selected` is its state and
   * `onPress` toggles it.
   */
  selected?: boolean;
  /** Show "No longer available" / "Edited since offered" — only for terms that can still be accepted. */
  showProblems?: boolean;
  /** Your own trade list: the item is locked by an accepted trade (isAvailable false there). */
  showInTrade?: boolean;
};

/** One item in a set of trade terms or a picker: photo, title, condition, value, and any problem with it. */
export function TradeItemRow({ item, onPress, selected, showProblems = false, showInTrade = false }: TradeItemRowProps) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const selectable = selected !== undefined;
  const unavailable = showProblems && !item.isAvailable;
  const inTrade = showInTrade && !item.isAvailable;

  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, opacity: unavailable ? 0.6 : 1 }}>
      <Thumbnail uri={item.photoUrl} label={item.title} size={48} />
      <View style={{ flex: 1, gap: theme.spacing.xxs }}>
        <Text style={{ fontWeight: theme.typography.weights.medium, textDecorationLine: unavailable ? 'line-through' : 'none' }} numberOfLines={2}>
          {item.title}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs, alignItems: 'center' }}>
          {item.conditionGrade ? (
            <Text variant="caption" color="secondary">
              {conditionLabel(item.conditionGrade)}
            </Text>
          ) : null}
          {unavailable ? <Badge label={t('item.unavailable')} tone="danger" /> : null}
          {inTrade ? <Badge label={t('item.inTrade')} tone="warning" /> : null}
          {showProblems && item.isChanged ? <Badge label={t('item.changed')} tone="warning" /> : null}
        </View>
      </View>
      {item.estimatedValue != null ? <Text color="brand">{formatCurrency(item.estimatedValue)}</Text> : null}
      {selectable ? (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: theme.radii.sm,
            borderWidth: 2,
            borderColor: selected ? theme.colors.brand : theme.colors.border,
            backgroundColor: selected ? theme.colors.brand : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {selected ? <Check size={16} color={theme.colors.onBrand} /> : null}
        </View>
      ) : null}
    </View>
  );

  const label = [
    item.title,
    conditionLabel(item.conditionGrade),
    item.estimatedValue != null ? t('item.worthAbout', { value: formatCurrency(item.estimatedValue) }) : null,
    unavailable ? t('item.unavailable') : null,
    inTrade ? t('item.inTrade') : null,
    showProblems && item.isChanged ? t('item.changed') : null,
  ]
    .filter(Boolean)
    .join(', ');
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={{ paddingVertical: theme.spacing.xs }}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole={selectable ? 'checkbox' : 'button'}
      accessibilityLabel={label}
      accessibilityState={selectable ? { checked: selected } : undefined}
      onPress={onPress}
      style={({ pressed }) => ({ paddingVertical: theme.spacing.xs, minHeight: 44, opacity: pressed ? 0.85 : 1 })}>
      {content}
    </Pressable>
  );
}
