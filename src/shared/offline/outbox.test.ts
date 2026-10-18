import AsyncStorage from '@react-native-async-storage/async-storage';
import { onlineManager } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react-native';
import {
  configureOutbox,
  discardOutbox,
  enqueue,
  outboxReady,
  resetOutboxForTests,
  setOutboxUser,
  startOutbox,
  useOutboxStore,
  type OutboxOp,
} from './outbox';

const sent: string[] = [];

// As App.tsx does at startup: sync when the connection comes back.
beforeAll(() => startOutbox());

beforeEach(async () => {
  resetOutboxForTests();
  await AsyncStorage.clear();
  sent.length = 0;
  configureOutbox({
    execute: async (op: OutboxOp) => {
      sent.push(op.description);
    },
    permanentFailure: () => null,
    onDrained: () => undefined,
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
  resetOutboxForTests();
});

test('queued changes survive an app restart and belong to the user who made them', async () => {
  onlineManager.setOnline(false);
  await setOutboxUser('alice');
  await enqueue({ type: 't', payload: {}, description: 'Alice 1' });
  await enqueue({ type: 't', payload: {}, description: 'Alice 2' });

  // "Restart": memory is gone, storage isn't.
  resetOutboxForTests();
  await setOutboxUser('bob');
  expect(useOutboxStore.getState().ops).toEqual([]);

  await setOutboxUser('alice');
  await outboxReady();
  expect(useOutboxStore.getState().ops.map(o => o.description)).toEqual(['Alice 1', 'Alice 2']);

  onlineManager.setOnline(true);
  await waitFor(() => expect(sent).toEqual(['Alice 1', 'Alice 2']));
});

test('a deliberate discard really forgets the queue', async () => {
  onlineManager.setOnline(false);
  await setOutboxUser('alice');
  await enqueue({ type: 't', payload: {}, description: 'Doomed' });

  await discardOutbox();
  resetOutboxForTests();
  await setOutboxUser('alice');
  await outboxReady();

  expect(useOutboxStore.getState().ops).toEqual([]);
});
