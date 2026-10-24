import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import { uuidv4 } from '@shared/utils/id';

export type WishlistEntry = components['schemas']['WishlistEntry'];
export type WishlistPriority = components['schemas']['WishlistPriority'];
export type CatalogItem = components['schemas']['CatalogItem'];
export type Match = components['schemas']['Match'];
export type MatchedItem = components['schemas']['MatchedItem'];

export const PRIORITIES: WishlistPriority[] = ['high', 'normal', 'low'];

// Your own wishlist is saved on the device (readable offline — e.g. checking
// what you're after at a convention); other users' wishlists sit with the rest
// of their profile under ['users', id] and aren't. Matches (C4) depend on
// wants, so they're refetched after every wishlist change. Writes are
// online-only, like the rest of trading.
export const wishlistKeys = {
  mine: ['wishlist'] as const,
  user: (userId: string) => ['users', userId, 'wishlist'] as const,
  matches: ['matches'] as const,
  catalogSearch: (q: string) => ['catalog', 'search', q] as const,
};

/** Server order: priority (high first), then newest first. */
function sortWants(entries: WishlistEntry[]): WishlistEntry[] {
  const rank = (e: WishlistEntry) => PRIORITIES.indexOf(e.priority);
  return [...entries].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
}

/**
 * The same normalisation the server matches titles with (case, accents and
 * punctuation ignored) — used to tell whether something is already wanted.
 */
export function normalizeTitle(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The want on `wants` for this catalog entry / title, if there is one (mirrors the server's already_wanted rule). */
export function findWant(wants: WishlistEntry[], { catalogItemId, title }: { catalogItemId?: string | null; title: string }) {
  return wants.find(w =>
    catalogItemId ? w.catalogItemId === catalogItemId : !w.catalogItemId && normalizeTitle(w.title) === normalizeTitle(title),
  );
}

export function useWishlist() {
  return useQuery({
    queryKey: wishlistKeys.mine,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wishlist');
      if (error) throw error;
      return data.data;
    },
  });
}

export function useUserWishlist(userId: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: wishlistKeys.user(userId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/users/{userId}/wishlist', { params: { path: { userId } } });
      if (error) throw error;
      return data.data;
    },
    enabled,
  });
}

/** Suggested direct trades: mutual first. Saved on the device like the wishlist. */
export function useMatches() {
  return useQuery({
    queryKey: wishlistKeys.matches,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/matches/suggested');
      if (error) throw error;
      return data.data;
    },
  });
}

export const MIN_CATALOG_QUERY = 2;

export function useCatalogSearch(q: string) {
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: wishlistKeys.catalogSearch(q),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/catalog/search', { params: { query: { q } } });
      if (error) throw error;
      return data.data;
    },
    enabled: q.length >= MIN_CATALOG_QUERY,
    staleTime: 5 * 60 * 1000,
  });
}

// ---- writes ----

function setMine(queryClient: QueryClient, update: (wants: WishlistEntry[]) => WishlistEntry[]) {
  queryClient.setQueryData<WishlistEntry[]>(wishlistKeys.mine, old => (old ? sortWants(update(old)) : old));
}

function afterWantsChanged(queryClient: QueryClient) {
  // matchCount on every want, and the suggested matches, follow from the wants.
  void queryClient.invalidateQueries({ queryKey: wishlistKeys.mine });
  void queryClient.invalidateQueries({ queryKey: wishlistKeys.matches });
}

export type NewWant = ({ catalogItemId: string; title?: never } | { title: string; catalogItemId?: never }) & {
  priority: WishlistPriority;
  notes: string | null;
};

export function useAddWant() {
  const queryClient = useQueryClient();
  return useMutation({
    // A lost connection is an error to retry, not a silent pause.
    networkMode: 'always',
    // Client id: a retry after a lost response can't add it twice.
    mutationFn: async (want: NewWant) => {
      const { data, error } = await apiClient.POST('/wishlist', { body: { id: uuidv4(), ...want } });
      if (error) throw error;
      return data;
    },
    onSuccess: created => {
      setMine(queryClient, wants => [created, ...wants.filter(w => w.id !== created.id)]);
      afterWantsChanged(queryClient);
    },
  });
}

export type WantChanges = { title?: string; priority?: WishlistPriority; notes?: string | null };

export function useUpdateWant(entryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (changes: WantChanges) => {
      const { data, error } = await apiClient.PATCH('/wishlist/{entryId}', { params: { path: { entryId } }, body: changes });
      if (error) throw error;
      return data;
    },
    onSuccess: updated => {
      setMine(queryClient, wants => wants.map(w => (w.id === updated.id ? updated : w)));
      afterWantsChanged(queryClient);
    },
  });
}

/** Removes the want right away; puts it back if the server says no. */
export function useDeleteWant() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (entry: WishlistEntry) => {
      const { error } = await apiClient.DELETE('/wishlist/{entryId}', { params: { path: { entryId: entry.id } } });
      if (error) throw error;
    },
    onMutate: entry => {
      setMine(queryClient, wants => wants.filter(w => w.id !== entry.id));
    },
    onError: (_error, entry) => {
      setMine(queryClient, wants => (wants.some(w => w.id === entry.id) ? wants : [...wants, entry]));
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: wishlistKeys.matches }),
  });
}
