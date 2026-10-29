import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { InfiniteList } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { UserRow } from '@features/profile/components/UserRow';
import { UserListSkeleton } from '@features/profile/components/UserListSkeleton';
import { useEventAttendees } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'EventAttendees'>;

/** Who's going to an event, most recent first. */
export function EventAttendeesScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('events');
  const attendees = useEventAttendees(route.params.eventId);

  return (
    <InfiniteList
      query={attendees}
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm }}
      renderItem={({ item }) => <UserRow user={item} onPress={() => navigation.push('UserProfile', { userId: item.id })} />}
      skeleton={<UserListSkeleton />}
      empty={{ title: t('attendees.empty') }}
    />
  );
}
