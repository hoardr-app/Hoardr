import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatRelativeTime } from '@shared/utils/format';
import { versionChanges, type TradeItem, type TradeVersion } from '../api';

const titles = (items: TradeItem[]) => items.map(i => i.title).join(', ');

function VersionEntry({ version, previous, partnerName, isCurrent }: { version: TradeVersion; previous?: TradeVersion; partnerName: string; isCurrent: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const mine = version.by === 'you';
  const who = previous
    ? mine
      ? t('history.counteredByYou')
      : t('history.countered', { name: partnerName })
    : mine
      ? t('history.offeredByYou')
      : t('history.offered', { name: partnerName });

  // The first offer lists its terms; every counter says exactly what it changed.
  let lines: string[];
  if (!previous) {
    lines = [t('history.terms', { give: titles(version.youGive), get: titles(version.youGet) })];
  } else {
    const { give, get } = versionChanges(previous, version);
    const changes: (string | null)[] = [
      get.added.length ? t('history.getAdded', { items: titles(get.added) }) : null,
      get.removed.length ? t('history.getRemoved', { items: titles(get.removed) }) : null,
      give.added.length ? t('history.giveAdded', { items: titles(give.added) }) : null,
      give.removed.length ? t('history.giveRemoved', { items: titles(give.removed) }) : null,
    ];
    lines = changes.filter((line): line is string => line !== null);
  }

  return (
    <Card style={{ gap: theme.spacing.xs, borderColor: isCurrent ? theme.colors.brand : theme.colors.border }} accessible>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm }}>
        <Text style={{ flex: 1, fontWeight: theme.typography.weights.bold }}>{who}</Text>
        <Text variant="caption" color="secondary">
          {formatRelativeTime(version.createdAt)}
        </Text>
      </View>
      {isCurrent ? (
        <Text variant="caption" color="brand">
          {t('history.current')}
        </Text>
      ) : null}
      {lines.map(line => (
        <Text key={line}>{line}</Text>
      ))}
      {version.message ? <Text color="secondary">{t('history.message', { text: version.message })}</Text> : null}
    </Card>
  );
}

/**
 * Every set of terms the trade went through, newest first — the original
 * offer in full, then each counteroffer as what it added and removed, with
 * its message. So a changed term can't go unnoticed. While the trade is
 * `open`, the newest is marked as the current terms.
 */
export function VersionHistory({ versions, partnerName, open }: { versions: TradeVersion[]; partnerName: string; open: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const entries = versions.map((version, i) => ({ version, previous: versions[i - 1] })).reverse();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="title" accessibilityRole="header">
        {t('history.heading')}
      </Text>
      {entries.map(({ version, previous }, i) => (
        <VersionEntry key={version.id} version={version} previous={previous} partnerName={partnerName} isCurrent={open && i === 0} />
      ))}
    </View>
  );
}
