import React from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View, type FlatListProps } from 'react-native';
import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '@shared/api/errors';
import type { Pages } from '@shared/api/pagination';
import { useTheme } from '@shared/theme/ThemeProvider';
import { Button } from './Button';
import { EmptyState, ErrorState } from './StateViews';
import { Text } from './Text';

/** What InfiniteList needs from useCursorQuery() — its return value fits as-is. */
export type CursorQuery<T> = Pick<
  UseInfiniteQueryResult<Pages<T>>,
  | 'isPending'
  | 'isError'
  | 'error'
  | 'fetchStatus'
  | 'hasNextPage'
  | 'isFetchingNextPage'
  | 'isFetchNextPageError'
  | 'isRefetching'
  | 'refetch'
  | 'fetchNextPage'
> & { items: T[] };

export type InfiniteListProps<T> = Omit<
  FlatListProps<T>,
  'data' | 'onEndReached' | 'refreshControl' | 'ListEmptyComponent' | 'ListFooterComponent'
> & {
  query: CursorQuery<T>;
  /** Shown (below the header) while the first page loads. */
  skeleton?: React.JSX.Element;
  empty: { title: string; message?: string; actionLabel?: string; onAction?: () => void };
};

/**
 * A paged list with the standard states (docs/FRONTEND_PLAN.md §3): skeleton
 * while loading, empty state, error with retry, pull-to-refresh, and the next
 * page loaded on scroll — with its own retry if only that page fails.
 */
export function InfiniteList<T extends { id: string }>({ query, skeleton, empty, ...listProps }: InfiniteListProps<T>) {
  const theme = useTheme();
  const { t } = useTranslation('common');

  if (query.isError && query.items.length === 0) {
    return <ErrorState message={apiErrorMessage(query.error)} onRetry={() => void query.refetch()} />;
  }

  // Never loaded, and offline: nothing to show until there's a connection.
  const offlineAndEmpty = query.isPending && query.fetchStatus === 'paused';

  const loadMore = () => {
    if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
      void query.fetchNextPage();
    }
  };

  let footer: React.JSX.Element | undefined;
  if (query.isFetchingNextPage) {
    footer = <ActivityIndicator accessibilityLabel={t('list.loadingMore')} style={{ padding: theme.spacing.lg }} color={theme.colors.brand} />;
  } else if (query.isFetchNextPageError) {
    footer = (
      <View style={{ alignItems: 'center', padding: theme.spacing.lg, gap: theme.spacing.sm }}>
        <Text color="secondary">{t('list.loadMoreFailed')}</Text>
        <Button label={t('actions.tryAgain')} variant="secondary" onPress={() => void query.fetchNextPage()} />
      </View>
    );
  }

  let emptyView: React.JSX.Element | undefined;
  if (offlineAndEmpty) {
    emptyView = <EmptyState title={t('offline.notLoadedTitle')} message={t('offline.notLoadedBody')} />;
  } else if (query.isPending) {
    emptyView = skeleton;
  } else {
    emptyView = <EmptyState {...empty} />;
  }

  return (
    <FlatList
      keyExtractor={item => item.id}
      {...listProps}
      data={query.items}
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={emptyView}
      ListFooterComponent={footer}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
    />
  );
}
