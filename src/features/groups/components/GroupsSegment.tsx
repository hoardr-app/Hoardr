import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { eventKeys, useGroups, type Group } from '../api';
import { GroupRow } from './GroupRow';
import { MyUpcomingEvents } from './GroupEvents';

const DEBOUNCE_MS = 300;

function GroupsSkeleton() {
  const theme = useTheme();
  const { t } = useTranslation('groups');
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityLabel={t('discover.loading')}>
      {[0, 1].map(i => (
        <Card key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
          <Skeleton width={40} height={40} radius={20} />
          <Skeleton width="60%" height={18} />
        </Card>
      ))}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * Discover › Groups: the events you're going to, your groups and ones to
 * join — or search results while searching.
 */
export function GroupsSegment({ header }: { header: React.ReactElement }) {
  const theme = useTheme();
  const { t } = useTranslation(['groups', 'common']);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const online = useIsOnline();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const searching = q.length >= 2;

  const mine = useGroups('mine');
  const suggested = useGroups('suggested');
  const results = useGroups('all', q, { enabled: searching });

  const open = (group: Group) => navigation.push('GroupDetail', { groupId: group.id });
  const rows = (groups: Group[]) => groups.map(g => <GroupRow key={g.id} group={g} onPress={() => open(g)} />);
  const queryClient = useQueryClient();
  const refresh = () =>
    void Promise.all(
      searching ? [results.refetch()] : [mine.refetch(), suggested.refetch(), queryClient.invalidateQueries({ queryKey: eventKeys.mine })],
    );

  let body: React.ReactNode;
  if (searching) {
    body = results.isError ? (
      <ErrorState message={apiErrorMessage(results.error)} onRetry={() => void results.refetch()} />
    ) : results.isPending ? (
      <GroupsSkeleton />
    ) : results.items.length ? (
      rows(results.items)
    ) : (
      <Text color="secondary">{t('discover.noResults', { query: q })}</Text>
    );
  } else {
    const mineOfflineEmpty = mine.isPending && mine.fetchStatus === 'paused';
    body = (
      <>
        <MyUpcomingEvents />
        <Section title={t('discover.yours')}>
          {mine.isError && !mine.data ? (
            <ErrorState message={apiErrorMessage(mine.error)} onRetry={() => void mine.refetch()} />
          ) : mineOfflineEmpty ? (
            <EmptyState title={t('common:offline.notLoadedTitle')} message={t('common:offline.notLoadedBody')} />
          ) : mine.isPending ? (
            <GroupsSkeleton />
          ) : mine.items.length ? (
            rows(mine.items)
          ) : (
            <Text color="secondary">{t('discover.noneYet')}</Text>
          )}
        </Section>
        {online ? (
          <Section title={t('discover.suggested')}>
            {suggested.isError && !suggested.data ? (
              <ErrorState message={apiErrorMessage(suggested.error)} onRetry={() => void suggested.refetch()} />
            ) : suggested.isPending ? (
              <GroupsSkeleton />
            ) : suggested.items.length ? (
              rows(suggested.items)
            ) : (
              <Text color="secondary">{t('discover.noSuggestions')}</Text>
            )}
            {suggested.hasNextPage ? (
              <Button
                label={t('discover.showMore')}
                variant="secondary"
                loading={suggested.isFetchingNextPage}
                onPress={() => void suggested.fetchNextPage()}
              />
            ) : null}
          </Section>
        ) : null}
      </>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={mine.isRefetching || suggested.isRefetching || results.isRefetching} onRefresh={refresh} />}>
      {header}
      {online ? (
        <>
          <Button label={t('discover.create')} onPress={() => navigation.navigate('GroupForm')} />
          <TextField
            label={t('discover.searchLabel')}
            placeholder={t('discover.searchPlaceholder')}
            value={text}
            onChangeText={setText}
            autoCorrect={false}
            returnKeyType="search"
          />
          {text.trim().length === 1 ? (
            <Text variant="caption" color="secondary">
              {t('discover.searchHint')}
            </Text>
          ) : null}
        </>
      ) : (
        <Text variant="caption" color="secondary">
          {t('discover.offline')}
        </Text>
      )}
      {body}
    </ScrollView>
  );
}
