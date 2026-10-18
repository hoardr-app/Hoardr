import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatCurrency } from '@shared/utils/format';
import { useItems } from '../api';

function Stat({ label, value, loading }: { label: string; value: string; loading: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation('collections');
  return (
    <View
      style={{ flex: 1, gap: theme.spacing.xxs }}
      accessible
      accessibilityLabel={loading ? t('stats.loadingLabel', { label }) : t('stats.valueLabel', { label, value })}>
      {loading ? <Skeleton width={48} height={22} /> : <Text variant="title">{value}</Text>}
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
}

export function CollectionStatsCard({ collectionId }: { collectionId: string | undefined }) {
  const theme = useTheme();
  const { t } = useTranslation('collections');
  // Derived from the locally saved items rather than a server stats call, so
  // it's right offline and reflects changes that haven't synced yet.
  const items = useItems(collectionId);
  // Stats are a nice-to-have on top of the list — on failure just hide them
  // rather than stacking a second error state above the list's own.
  if (items.isError) return null;

  const loading = items.isPending;
  const list = items.data ?? [];
  const totalValue = list.reduce((sum, i) => sum + (i.estimatedValue ?? 0), 0);

  return (
    <Card style={{ flexDirection: 'row', gap: theme.spacing.md }}>
      <Stat label={t('stats.items')} value={String(list.length)} loading={loading} />
      <Stat label={t('stats.estValue')} value={formatCurrency(totalValue)} loading={loading} />
      {/* Set completion needs catalog set data that doesn't exist yet (FRONTEND_PLAN.md Phase A). */}
      <Stat label={t('stats.setCompletion')} value="—" loading={loading} />
    </Card>
  );
}
