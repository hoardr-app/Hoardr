import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { Group } from '../api';

/** A group in a list: name, size, upcoming events, and whether you're in it. */
export function GroupRow({ group, onPress }: { group: Group; onPress: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('groups');
  const facts = [
    t('row.members', { count: group.memberCount }),
    group.upcomingEventCount ? t('row.events', { count: group.upcomingEventCount }) : null,
  ].filter(Boolean);
  const role = group.myRole === 'owner' ? t('row.owner') : group.myRole === 'member' ? t('row.member') : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[group.name, ...facts, role].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <Avatar uri={null} name={group.name} />
        <View style={{ flex: 1, gap: theme.spacing.xxs }}>
          <Text style={{ fontWeight: theme.typography.weights.bold }} numberOfLines={1}>
            {group.name}
          </Text>
          <Text variant="caption" color="secondary">
            {facts.join(' · ')}
          </Text>
        </View>
        {role ? <Badge label={role} tone={group.myRole === 'owner' ? 'brand' : 'neutral'} /> : null}
      </Card>
    </Pressable>
  );
}
