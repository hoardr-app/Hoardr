import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { onlineManager } from '@tanstack/react-query';
import { create } from 'zustand';
import { uuidv4 } from '@shared/utils/id';

// Durable queue of writes the server hasn't confirmed yet ("outbox").
//
// Features apply a change to their local data immediately, then enqueue an
// op describing it. Ops are persisted per user (AsyncStorage) the moment
// they're enqueued, so they survive app restarts, and are sent to the server
// strictly in order whenever we're online. Order matters: "create collection"
// must reach the server before "add item to it".
//
// This module is domain-agnostic; features plug in how to execute an op and
// how to classify failures via configureOutbox().

export type OutboxOp<P = unknown> = {
  id: string;
  type: string;
  payload: P;
  /** Human-readable, for the "couldn't be saved" list, e.g. 'Add “Charizard”'. */
  description: string;
  createdAt: string;
  attempts: number;
};

export type RejectedOp = { op: OutboxOp; message: string; rejectedAt: string };

/** idle: nothing to do · syncing: sending · retrying: last attempt failed, will retry · offline: waiting for a connection */
export type SyncStatus = 'idle' | 'syncing' | 'retrying' | 'offline';

type OutboxState = {
  ops: OutboxOp[];
  /** Ops the server refused for good (validation, conflicts) — shown to the user, then dismissed. */
  rejected: RejectedOp[];
  status: SyncStatus;
  lastError: string | null;
};

export const useOutboxStore = create<OutboxState>(() => ({ ops: [], rejected: [], status: 'idle', lastError: null }));

export type OutboxConfig = {
  execute: (op: OutboxOp) => Promise<void>;
  /** A message if the failure is permanent (op is dropped and reported); null to retry later (network, 5xx). */
  permanentFailure: (error: unknown) => string | null;
  /** Called after the queue drained having sent something — e.g. refetch to pick up server-computed fields. */
  onDrained: () => void;
};

const BASE_RETRY_MS = 2000;
const MAX_RETRY_MS = 60_000;

let config: OutboxConfig | null = null;
let userKey: string | null = null;
let ready: Promise<void> = Promise.resolve();
let flushing = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = BASE_RETRY_MS;
let started = false;

const storageKey = (userId: string) => `hoardr-outbox:${userId}`;
const state = () => useOutboxStore.getState();

export function configureOutbox(c: OutboxConfig) {
  config = c;
}

/** Flush on reconnect and when the app comes back to the foreground. Call once at startup. */
export function startOutbox() {
  if (started) return;
  started = true;
  onlineManager.subscribe(online => {
    if (online) void flushOutbox();
    else useOutboxStore.setState({ status: 'offline' });
  });
  AppState.addEventListener('change', s => {
    if (s === 'active') void flushOutbox();
  });
}

async function persist() {
  if (!userKey) return;
  const { ops, rejected } = state();
  await AsyncStorage.setItem(storageKey(userKey), JSON.stringify({ ops, rejected }));
}

function clearRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

/**
 * Switches to `userId`'s outbox (loading what they left unsynced last time),
 * or to none on sign-out. Their queue stays on disk across sign-outs caused by
 * an expired session, so nothing is lost if they sign back in.
 */
export function setOutboxUser(userId: string | null): Promise<void> {
  if (userId === userKey) return ready;
  userKey = userId;
  clearRetry();
  retryDelay = BASE_RETRY_MS;
  useOutboxStore.setState({ ops: [], rejected: [], status: 'idle', lastError: null });
  if (!userId) {
    ready = Promise.resolve();
    return ready;
  }
  ready = AsyncStorage.getItem(storageKey(userId))
    .then(raw => {
      if (userKey !== userId || !raw) return;
      const saved = JSON.parse(raw) as Partial<Pick<OutboxState, 'ops' | 'rejected'>>;
      useOutboxStore.setState({ ops: saved.ops ?? [], rejected: saved.rejected ?? [] });
    })
    .catch(() => undefined)
    .finally(() => void flushOutbox());
  return ready;
}

/** Deliberately throws away the current user's unsynced changes (user chose to). */
export async function discardOutbox() {
  const key = userKey;
  clearRetry();
  useOutboxStore.setState({ ops: [], rejected: [], status: 'idle', lastError: null });
  if (key) await AsyncStorage.removeItem(storageKey(key));
}

/** Resolves once the signed-in user's saved queue has been loaded. */
export function outboxReady(): Promise<void> {
  return ready;
}

export function pendingOps(): OutboxOp[] {
  return state().ops;
}

export function dismissRejected() {
  useOutboxStore.setState({ rejected: [] });
  void persist();
}

export async function enqueue<P>(op: { type: string; payload: P; description: string }): Promise<OutboxOp<P>> {
  const full: OutboxOp<P> = { ...op, id: uuidv4(), createdAt: new Date().toISOString(), attempts: 0 };
  useOutboxStore.setState(s => ({ ops: [...s.ops, full as OutboxOp] }));
  await persist();
  void flushOutbox();
  return full;
}

export function isFlushing() {
  return flushing;
}

/** Sends queued ops in order until the queue is empty, we go offline, or a request fails transiently. */
export async function flushOutbox(): Promise<void> {
  if (flushing || !config) return;
  if (!onlineManager.isOnline()) {
    if (state().ops.length) useOutboxStore.setState({ status: 'offline' });
    return;
  }
  flushing = true;
  clearRetry();
  const forUser = userKey;
  let sent = 0;
  try {
    for (let op = state().ops[0]; op && userKey === forUser; op = state().ops[0]) {
      useOutboxStore.setState({ status: 'syncing' });
      try {
        await config.execute(op);
        sent++;
        retryDelay = BASE_RETRY_MS;
        useOutboxStore.setState(s => ({ ops: s.ops.filter(o => o.id !== op.id), lastError: null }));
        await persist();
      } catch (error) {
        const permanent = config.permanentFailure(error);
        if (permanent !== null) {
          // Later ops may depend on this one (e.g. items in a collection whose
          // creation was refused); they'll fail on their own and be reported too.
          useOutboxStore.setState(s => ({
            ops: s.ops.filter(o => o.id !== op.id),
            rejected: [...s.rejected, { op, message: permanent, rejectedAt: new Date().toISOString() }],
          }));
          sent++;
          await persist();
          continue;
        }
        const message = error instanceof Error ? error.message : 'Could not reach the server';
        useOutboxStore.setState(s => ({
          ops: s.ops.map(o => (o.id === op.id ? { ...o, attempts: o.attempts + 1 } : o)),
          status: onlineManager.isOnline() ? 'retrying' : 'offline',
          lastError: message,
        }));
        await persist();
        retryTimer = setTimeout(() => void flushOutbox(), retryDelay);
        retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
        return;
      }
    }
    useOutboxStore.setState({ status: 'idle', lastError: null });
    if (sent > 0) config.onDrained();
  } finally {
    flushing = false;
  }
}

/** Test helper: forget everything without touching storage. */
export function resetOutboxForTests() {
  clearRetry();
  userKey = null;
  ready = Promise.resolve();
  flushing = false;
  retryDelay = BASE_RETRY_MS;
  useOutboxStore.setState({ ops: [], rejected: [], status: 'idle', lastError: null });
}
