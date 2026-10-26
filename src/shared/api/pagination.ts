import { useMemo } from 'react';
import { useInfiniteQuery, type InfiniteData, type QueryClient, type QueryKey } from '@tanstack/react-query';

// Cursor pagination (ARCHITECTURE.md §8): every paged endpoint returns
// { data, nextCursor }, and the next page is requested with ?cursor=nextCursor.
// The cursor is opaque — never build or parse one in the app.

export type Page<T> = { data: T[]; nextCursor: string | null };
export type Pages<T> = InfiniteData<Page<T>, string | undefined>;

/**
 * useInfiniteQuery wired for { data, nextCursor } pages. `fetchPage` gets the
 * cursor (undefined for the first page) and must throw on error. `items` is
 * every loaded page flattened, in order.
 */
export function useCursorQuery<T>({
  queryKey,
  fetchPage,
  enabled,
  ...options
}: {
  queryKey: QueryKey;
  fetchPage: (cursor: string | undefined) => Promise<Page<T>>;
  enabled?: boolean;
  /** e.g. NOT_PERSISTED from ./queryClient. */
  meta?: Record<string, unknown>;
  gcTime?: number;
}) {
  const query = useInfiniteQuery<Page<T>, Error, Pages<T>, QueryKey, string | undefined>({
    ...options,
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: undefined,
    getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
    enabled,
  });
  const items = useMemo(() => query.data?.pages.flatMap(p => p.data) ?? [], [query.data]);
  return { ...query, items };
}

// ---- optimistic edits inside cached pages ----
// Each helper applies to every cached paged query whose key starts with
// `queryKey` (e.g. ['feed'] covers both the following and everyone feeds), so
// a post that appears in several lists stays consistent in all of them.

type WithId = { id: string };

// A prefix like ['users'] can also match non-paged queries (a profile); leave those alone.
export const isPages = <T>(data: unknown): data is Pages<T> => Array.isArray((data as Pages<T> | undefined)?.pages);

function mapPages<T>(queryClient: QueryClient, queryKey: QueryKey, fn: (data: T[], pageIndex: number) => T[]) {
  queryClient.setQueriesData<unknown>({ queryKey }, (old: unknown) =>
    isPages<T>(old) ? { ...old, pages: old.pages.map((page, i) => ({ ...page, data: fn(page.data, i) })) } : old,
  );
}

/** Replaces the entry with `id` by `update(entry)` wherever it's cached. */
export function updateInPages<T extends WithId>(queryClient: QueryClient, queryKey: QueryKey, id: string, update: (entry: T) => T) {
  mapPages<T>(queryClient, queryKey, data => data.map(entry => (entry.id === id ? update(entry) : entry)));
}

/** Drops the entry with `id` wherever it's cached. */
export function removeFromPages<T extends WithId>(queryClient: QueryClient, queryKey: QueryKey, id: string) {
  mapPages<T>(queryClient, queryKey, data => data.filter(entry => entry.id !== id));
}

/** Drops every entry matching `predicate` wherever it's cached (e.g. everything by a blocked user). */
export function removeWhereInPages<T>(queryClient: QueryClient, queryKey: QueryKey, predicate: (entry: T) => boolean) {
  mapPages<T>(queryClient, queryKey, data => data.filter(entry => !predicate(entry)));
}

/** Puts `entry` first in the first page (newest-first lists), unless it's already there. */
export function prependToPages<T extends WithId>(queryClient: QueryClient, queryKey: QueryKey, entry: T) {
  mapPages<T>(queryClient, queryKey, (data, i) => (i === 0 && !data.some(e => e.id === entry.id) ? [entry, ...data] : data));
}

/** Appends `entry` to the last loaded page (oldest-first lists, e.g. comments). */
export function appendToPages<T extends WithId>(queryClient: QueryClient, queryKey: QueryKey, entry: T) {
  queryClient.setQueriesData<unknown>({ queryKey }, (old: unknown) => {
    if (!isPages<T>(old) || old.pages.some(p => p.data.some(e => e.id === entry.id))) return old;
    const last = old.pages.length - 1;
    return { ...old, pages: old.pages.map((page, i) => (i === last ? { ...page, data: [...page.data, entry] } : page)) };
  });
}

/**
 * Keeps only the first page of a cached paged query. Long lists shouldn't be
 * saved to the device whole (the persisted cache is one JSON blob), and a
 * refetch of N pages costs N requests — the first page is enough to show
 * something instantly on the next launch.
 */
export function trimToFirstPage<T>(data: Pages<T>): Pages<T> {
  return data.pages.length <= 1 ? data : { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) };
}
