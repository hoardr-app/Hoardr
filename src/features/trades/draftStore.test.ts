import { useTradeDraft } from './draftStore';

const draft = () => useTradeDraft.getState();

beforeEach(() => draft().reset());

test('opening the composer for someone new starts a fresh draft with what was pre-selected', () => {
  draft().start({ kind: 'propose', partnerId: 'u_mira' }, { youGet: ['i_falcon'], youGive: ['i_xwing'] });
  const first = draft().id;
  expect(draft()).toMatchObject({ youGet: ['i_falcon'], youGive: ['i_xwing'], message: '' });

  draft().start({ kind: 'propose', partnerId: 'u_jonas' }, { youGet: ['i_blastoise'] });
  expect(draft()).toMatchObject({ youGet: ['i_blastoise'], youGive: [] });
  expect(draft().id).not.toBe(first);
});

test('coming back to the same draft keeps it and adds the new pre-selection', () => {
  draft().start({ kind: 'propose', partnerId: 'u_mira' }, { youGet: ['i_falcon'] });
  draft().setMessage('Hi!');
  draft().toggleGive('i_xwing');
  const id = draft().id;

  draft().start({ kind: 'propose', partnerId: 'u_mira' }, { youGet: ['i_slave', 'i_falcon'] });
  expect(draft()).toMatchObject({ id, youGet: ['i_falcon', 'i_slave'], youGive: ['i_xwing'], message: 'Hi!' });
});

test('a counter draft belongs to one version of the trade', () => {
  draft().start({ kind: 'counter', tradeId: 't1', versionId: 'v1' }, { youGive: ['a'], youGet: ['b'] });
  draft().toggleGet('c');
  draft().start({ kind: 'counter', tradeId: 't1', versionId: 'v1' });
  expect(draft().youGet).toEqual(['b', 'c']);

  // The partner countered meanwhile: start over from the newer terms.
  draft().start({ kind: 'counter', tradeId: 't1', versionId: 'v2' }, { youGive: ['a'], youGet: ['d'] });
  expect(draft()).toMatchObject({ youGive: ['a'], youGet: ['d'] });
});

test('toggle and deselect', () => {
  draft().start({ kind: 'propose', partnerId: 'u_mira' }, { youGive: ['a', 'b'], youGet: ['c'] });
  draft().toggleGive('a');
  draft().toggleGet('d');
  expect(draft()).toMatchObject({ youGive: ['b'], youGet: ['c', 'd'] });
  draft().deselect(['b', 'd']);
  expect(draft()).toMatchObject({ youGive: [], youGet: ['c'] });
});
