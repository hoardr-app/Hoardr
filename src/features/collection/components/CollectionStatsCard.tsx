import React from 'react';
import { View } from 'react-native';
import { Card, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatCurrency } from '@shared/utils/format';
import { useCollectionStats } from '../api';

function Stat({ label, value, loading }: { label: string; value: string; loading: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, gap: theme.spacing.xxs }} accessible accessibilityLabel={loading ? `${label}: loading` : `${label}: ${value}`}>
      {loading ? <Skeleton width={48} height={22} /> : <Text variant="title">{value}</Text>}
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
}

export function CollectionStatsCard({ collectionId }: { collectionId: string | undefined }) {
  const theme = useTheme();
  const stats = useCollectionStats(collectionId);
  // Stats are a nice-to-have on top of the list — on failure just hide them
  // rather than stacking a second error state above the list's own.
  if (stats.isError) return null;

  const loading = stats.isPending;
  const data = stats.data;
  const completion = data?.completionPercent;

  return (
    <Card style={{ flexDirection: 'row', gap: theme.spacing.md }}>
      <Stat label="Items" value={String(data?.itemCount ?? 0)} loading={loading} />
      <Stat label="Est. value" value={formatCurrency(data?.totalEstimatedValue ?? 0)} loading={loading} />
      {/* Set completion needs catalog set data that doesn't exist yet (FRONTEND_PLAN.md Phase A). */}
      <Stat label="Set completion" value={completion != null ? `${Math.round(completion)}%` : '—'} loading={loading} />
    </Card>
  );
}
