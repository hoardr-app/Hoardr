import { create } from 'zustand';
import { uuidv4 } from '@shared/utils/id';

// The trade offer being put together. Local UI state (ARCHITECTURE.md §5.1),
// in memory: it survives leaving the composer (to look at an item, a profile)
// but not app restarts. One draft at a time, like the post composer.

/** Which offer a draft is for: a new one to a partner, or a counter to one version of a trade. */
export type DraftTarget = { kind: 'propose'; partnerId: string } | { kind: 'counter'; tradeId: string; versionId: string };

const targetKey = (target: DraftTarget) =>
  target.kind === 'propose' ? `propose:${target.partnerId}` : `counter:${target.tradeId}:${target.versionId}`;

type DraftState = {
  /** Which offer this draft is for (null: no draft). */
  key: string | null;
  /** Sent as the new trade's / version's id, so a retry after a lost response can't send it twice. */
  id: string;
  youGive: string[];
  youGet: string[];
  message: string;
  /**
   * Opens the draft for `target`. A different target starts a fresh draft
   * with `preselect`; the same one keeps what was there and adds `preselect`
   * (e.g. "Propose a trade for this" on another item of the same collector).
   */
  start: (target: DraftTarget, preselect?: { youGive?: string[]; youGet?: string[] }) => void;
  toggleGive: (itemId: string) => void;
  toggleGet: (itemId: string) => void;
  /** Drops items that turned out to be unavailable. */
  deselect: (itemIds: string[]) => void;
  setMessage: (message: string) => void;
  /** After sending (or discarding). */
  reset: () => void;
};

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
const union = (list: string[], more: string[] = []) => [...list, ...more.filter(id => !list.includes(id))];
const empty = () => ({ key: null, id: uuidv4(), youGive: [], youGet: [], message: '' });

export const useTradeDraft = create<DraftState>(set => ({
  ...empty(),
  start: (target, preselect = {}) =>
    set(state =>
      state.key === targetKey(target)
        ? { youGive: union(state.youGive, preselect.youGive), youGet: union(state.youGet, preselect.youGet) }
        : { ...empty(), key: targetKey(target), youGive: preselect.youGive ?? [], youGet: preselect.youGet ?? [] },
    ),
  toggleGive: itemId => set(state => ({ youGive: toggle(state.youGive, itemId) })),
  toggleGet: itemId => set(state => ({ youGet: toggle(state.youGet, itemId) })),
  deselect: itemIds => set(state => ({ youGive: state.youGive.filter(id => !itemIds.includes(id)), youGet: state.youGet.filter(id => !itemIds.includes(id)) })),
  setMessage: message => set({ message }),
  reset: () => set(empty()),
}));
