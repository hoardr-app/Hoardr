import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_VIEW_OPTIONS, type ViewOptions } from './itemView';

// Local UI state only (server state lives in React Query — see
// ARCHITECTURE.md §5.1). Persisted so a collection's grouping/sorting
// survives app restarts; it's a per-device preference, not synced.

export type CollectionViewMode = 'list' | 'grid';

type CollectionUiState = {
  viewMode: CollectionViewMode;
  setViewMode: (mode: CollectionViewMode) => void;
  /** collectionId -> how that collection's items are grouped/sorted/filtered. */
  viewOptions: Record<string, ViewOptions>;
  setViewOptions: (collectionId: string, options: ViewOptions) => void;
};

export const useCollectionUiStore = create<CollectionUiState>()(
  persist(
    set => ({
      viewMode: 'list',
      setViewMode: viewMode => set({ viewMode }),
      viewOptions: {},
      setViewOptions: (collectionId, options) =>
        set(state => ({ viewOptions: { ...state.viewOptions, [collectionId]: options } })),
    }),
    {
      name: 'hoardr-collection-ui',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ viewMode, viewOptions }) => ({ viewMode, viewOptions }),
    },
  ),
);

export function useViewOptions(collectionId: string): ViewOptions {
  return useCollectionUiStore(s => s.viewOptions[collectionId] ?? DEFAULT_VIEW_OPTIONS);
}
