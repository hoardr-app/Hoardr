import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Badge, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { deviceLocale } from '@shared/i18n';
import { formatTimeRange } from '@shared/utils/format';
import type { GroupEvent } from '../api';

const monthFormat = new Intl.DateTimeFormat(deviceLocale, { month: 'short' });

/** An event in a list: a calendar-leaf date, title, when and where, how many are going. */
export function EventRow({ event, onPress, showGroup = false }: { event: GroupEvent; onPress: () => void; showGroup?: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation('events');
  const start = new Date(event.startsAt);
  const when = formatTimeRange(event.startsAt, event.endsAt);
  const going = t('row.going', { count: event.goingCount });
  const label = [
    t('row.a11y', { title: event.title, when, city: event.city, going }),
    showGroup ? event.group.name : null,
    event.myRsvp ? t('row.youreGoing') : null,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <View
          style={{
            width: 48,
            alignItems: 'center',
            paddingVertical: theme.spacing.xs,
            borderRadius: theme.radii.md,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}>
          <Text variant="caption" color="brand" style={{ fontWeight: theme.typography.weights.bold, textTransform: 'uppercase' }}>
            {monthFormat.format(start)}
          </Text>
          <Text variant="title">{start.getDate()}</Text>
        </View>
        <View style={{ flex: 1, gap: theme.spacing.xxs }}>
          <Text style={{ fontWeight: theme.typography.weights.bold }} numberOfLines={2}>
            {event.title}
          </Text>
          <Text variant="caption" color="secondary" numberOfLines={1}>
            {when}
          </Text>
          <Text variant="caption" color="secondary" numberOfLines={1}>
            {[showGroup ? event.group.name : null, event.city, going].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {event.myRsvp ? <Badge label={t('row.youreGoing')} tone="success" /> : null}
      </Card>
    </Pressable>
  );
}
