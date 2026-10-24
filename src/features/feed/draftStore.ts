import { create } from 'zustand';
import { uuidv4 } from '@shared/utils/id';

// The post being written. Local UI state (ARCHITECTURE.md §5.1), kept in
// memory so it survives leaving the composer — e.g. to take a photo or pick
// an item — but not app restarts (a camera photo's temp file may not either).

type DraftState = {
  /** Sent as the post's id, so retrying after a lost response can't post twice. */
  id: string;
  text: string;
  /** Local path/URI of the chosen photo, not yet uploaded. */
  photoPath: string | null;
  itemId: string | null;
  setText: (text: string) => void;
  setPhoto: (path: string | null) => void;
  setItem: (itemId: string | null) => void;
  /** After posting (or discarding): start a fresh draft. */
  reset: () => void;
};

const empty = () => ({ id: uuidv4(), text: '', photoPath: null, itemId: null });

export const usePostDraft = create<DraftState>(set => ({
  ...empty(),
  setText: text => set({ text }),
  setPhoto: photoPath => set({ photoPath }),
  setItem: itemId => set({ itemId }),
  reset: () => set(empty()),
}));

export const isDraftEmpty = (draft: Pick<DraftState, 'text' | 'photoPath' | 'itemId'>) =>
  !draft.text.trim() && !draft.photoPath && !draft.itemId;
