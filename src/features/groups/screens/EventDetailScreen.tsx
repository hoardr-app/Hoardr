import React, { useLayoutEffect } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CalendarDays, MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorCode, apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import { formatTimeRange } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { hasEnded, useDeleteEvent, useEvent, useGroup, useSetRsvp } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'EventDetail'>;

function Fact({ icon: Icon, children }: { icon: typeof MapPin; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ paddingTop: 2 }}>
        <Icon color={theme.colors.textSecondary} size={18} />
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

/**
 * An event: when and where, who's going, and going / not going — for members
 * of its group, until it has ended. The creator or group owner can edit or
 * delete it; everyone else can report it.
 */
export function EventDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['events', 'safety', 'common']);
  const { eventId } = route.params;
  const event = useEvent(eventId);
  const data = event.data;
  // Whether you can say you're going depends on being in the group.
  const group = useGroup(data?.group.id ?? '', { enabled: Boolean(data) });
  const setRsvp = useSetRsvp();
  const deleteEvent = useDeleteEvent();
  const online = useIsOnline();

  useLayoutEffect(() => {
    if (!data) return;
    const confirmDelete = () =>
      Alert.alert(t('detail.deleteTitle', { title: data.title }), t('detail.deleteBody'), [
        { text: t('common:actions.cancel'), style: 'cancel' },
        {
          text: t('common:actions.delete'),
          style: 'destructive',
          onPress: () => deleteEvent.mutate(data, { onSuccess: () => navigation.goBack(), onError: () => Alert.alert(t('detail.deleteFailed')) }),
        },
      ]);
    const report = () =>
      navigation.navigate('Report', {
        targetType: 'event',
        targetId: data.id,
        subject: data.title,
        user: { id: data.createdBy.id, name: data.createdBy.displayName },
      });
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('safety:menu.more')}
          hitSlop={theme.spacing.md}
          onPress={() =>
            Alert.alert(
              data.title,
              undefined,
              data.canEdit
                ? [
                    { text: t('detail.edit'), onPress: () => navigation.navigate('EventForm', { eventId: data.id }) },
                    { text: t('detail.delete'), style: 'destructive', onPress: confirmDelete },
                    { text: t('common:actions.cancel'), style: 'cancel' },
                  ]
                : [
                    { text: t('detail.report'), onPress: report },
                    { text: t('common:actions.cancel'), style: 'cancel' },
                  ],
            )
          }>
          <Text variant="title" color="secondary">
            ⋯
          </Text>
        </Pressable>
      ),
    });
  }, [navigation, data, t, theme, deleteEvent]);

  if (event.isError && !data) {
    return apiErrorCode(event.error) === 'not_found' ? (
      <ErrorState message={t('detail.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(event.error)} onRetry={() => void event.refetch()} />
    );
  }
  if (!data) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }} accessibilityLabel={t('detail.loading')}>
        <Skeleton width="70%" height={28} />
        <Skeleton width="50%" />
        <Skeleton height={44} />
      </View>
    );
  }

  const ended = hasEnded(data);
  const isMember = Boolean(group.data?.myRole);
  const rsvp = (going: boolean) => setRsvp.mutate({ event: data, going }, { onError: () => Alert.alert(t('detail.rsvpFailed')) });

  let action: React.ReactNode;
  if (ended) {
    action = <Text color="secondary">{t('detail.ended')}</Text>;
  } else if (data.myRsvp) {
    action = (
      <View style={{ gap: theme.spacing.sm }}>
        <Text color="success" style={{ fontWeight: theme.typography.weights.bold }}>
          {t('detail.youreGoing')}
        </Text>
        <Button label={t('detail.notGoing')} variant="secondary" disabled={!online || setRsvp.isPending} onPress={() => rsvp(false)} />
      </View>
    );
  } else if (group.data && !isMember) {
    action = (
      <View style={{ gap: theme.spacing.sm }}>
        <Text color="secondary">{t('detail.joinToGo', { name: data.group.name })}</Text>
        <Button label={t('detail.openGroup')} variant="secondary" onPress={() => navigation.push('GroupDetail', { groupId: data.group.id })} />
      </View>
    );
  } else {
    action = (
      <Button
        label={t('detail.going')}
        accessibilityLabel={t('detail.goingButtonA11y', { title: data.title })}
        disabled={!online || setRsvp.isPending || !group.data}
        onPress={() => rsvp(true)}
      />
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      refreshControl={<RefreshControl refreshing={event.isRefetching} onRefresh={() => void Promise.all([event.refetch(), group.refetch()])} />}>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="heading" accessibilityRole="header">
          {data.title}
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('detail.inGroupA11y', { name: data.group.name })}
          onPress={() => navigation.push('GroupDetail', { groupId: data.group.id })}
          hitSlop={4}>
          <Text color="brand">{t('detail.inGroup', { name: data.group.name })}</Text>
        </Pressable>
      </View>

      <View style={{ gap: theme.spacing.md }}>
        <Fact icon={CalendarDays}>
          <Text>{formatTimeRange(data.startsAt, data.endsAt)}</Text>
        </Fact>
        <Fact icon={MapPin}>
          <Text>{data.location}</Text>
          <Text color="secondary">{data.city}</Text>
        </Fact>
      </View>

      {data.description ? <Text>{data.description}</Text> : null}

      <View style={{ gap: theme.spacing.xs }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('detail.goingList', { count: data.goingCount })}
          onPress={() => navigation.push('EventAttendees', { eventId: data.id })}
          hitSlop={4}>
          <Text color="brand" style={{ fontWeight: theme.typography.weights.bold }}>
            {t('row.going', { count: data.goingCount })}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => navigation.push('UserProfile', { userId: data.createdBy.id })} hitSlop={4}>
          <Text variant="caption" color="secondary">
            {t('detail.createdBy', { name: data.createdBy.displayName })}
          </Text>
        </Pressable>
      </View>

      {action}
      {!online && !ended ? (
        <Text variant="caption" color="secondary">
          {t('detail.offline')}
        </Text>
      ) : null}
    </ScrollView>
  );
}
