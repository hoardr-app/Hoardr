import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Card, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useGroupEvents, useMyEvents, type EventWhen, type Group } from '../api';
import { EventRow } from './EventRow';

function EventsSkeleton() {
  const theme = useTheme();
  const { t } = useTranslation('events');
  return (
    <View accessibilityLabel={t('section.loading')}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <Skeleton width={48} height={48} />
        <Skeleton width="60%" height={18} />
      </Card>
    </View>
  );
}

function EventList({ groupId, when, empty }: { groupId: string; when: EventWhen; empty: string }) {
  const theme = useTheme();
  const { t } = useTranslation('events');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const events = useGroupEvents(groupId, when);

  if (events.isError && !events.data) return <Text color="danger">{apiErrorMessage(events.error)}</Text>;
  if (events.isPending) return <EventsSkeleton />;
  return (
    <View style={{ gap: theme.spacing.md }}>
      {events.items.length ? (
        events.items.map(e => <EventRow key={e.id} event={e} onPress={() => navigation.push('EventDetail', { eventId: e.id })} />)
      ) : (
        <Text color="secondary">{empty}</Text>
      )}
      {events.hasNextPage ? (
        <Button label={t('section.showMore')} variant="secondary" loading={events.isFetchingNextPage} onPress={() => void events.fetchNextPage()} />
      ) : null}
    </View>
  );
}

/** A group's events on its screen: what's coming up (members can plan one), and past ones on request. */
export function GroupEvents({ group }: { group: Group }) {
  const theme = useTheme();
  const { t } = useTranslation('events');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const online = useIsOnline();
  const [showPast, setShowPast] = useState(false);
  const isMember = Boolean(group.myRole);

  return (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        {t('section.title')}
      </Text>
      {isMember ? (
        <Button label={t('section.plan')} variant="secondary" disabled={!online} onPress={() => navigation.navigate('EventForm', { groupId: group.id })} />
      ) : null}
      <EventList groupId={group.id} when="upcoming" empty={isMember ? t('section.noUpcomingMember') : t('section.noUpcoming')} />
      <Button
        label={showPast ? t('section.hidePast') : t('section.showPast')}
        variant="secondary"
        onPress={() => setShowPast(v => !v)}
      />
      {showPast ? (
        <View style={{ gap: theme.spacing.md }}>
          <Text style={{ fontWeight: theme.typography.weights.bold }} accessibilityRole="header">
            {t('section.past')}
          </Text>
          <EventList groupId={group.id} when="past" empty={t('section.noPast')} />
        </View>
      ) : null}
    </View>
  );
}

/** Discover › Groups: the upcoming events you're going to (saved on the device). Nothing when there are none. */
export function MyUpcomingEvents() {
  const theme = useTheme();
  const { t } = useTranslation('events');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const events = useMyEvents();
  if (!events.items.length) return null;
  return (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        {t('mine.title')}
      </Text>
      {events.items.map(e => (
        <EventRow key={e.id} event={e} showGroup onPress={() => navigation.push('EventDetail', { eventId: e.id })} />
      ))}
      {events.hasNextPage ? (
        <Button label={t('section.showMore')} variant="secondary" loading={events.isFetchingNextPage} onPress={() => void events.fetchNextPage()} />
      ) : null}
    </View>
  );
}
