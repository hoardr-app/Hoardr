import type { Item } from './api';
import { applyView, DEFAULT_VIEW_OPTIONS, sanitizeViewOptions, tagLabelsFor, tagSortKey, type ViewOptions } from './itemView';
import type { TagCategory } from './tagsApi';

const pokemon: TagCategory = {
  id: 'pkmn',
  collectionId: 'c',
  name: 'Pokémon',
  values: [
    { id: 'charizard', label: 'Charizard', position: 0 },
    { id: 'pikachu', label: 'Pikachu', position: 1 },
  ],
};
// Deliberately not alphabetical: sorting must follow position, not label.
const rarity: TagCategory = {
  id: 'rarity',
  collectionId: 'c',
  name: 'Rarity',
  values: [
    { id: 'common', label: 'Common', position: 0 },
    { id: 'rare', label: 'Rare', position: 1 },
    { id: 'ex', label: 'EX', position: 2 },
  ],
};
const categories = [pokemon, rarity];

function card(id: string, tags: Record<string, string>, extra: Partial<Item> = {}): Item {
  return {
    id,
    collectionId: 'c',
    title: id,
    conditionGrade: 'good',
    isOpenToTrade: false,
    createdAt: '2026-01-01T00:00:00Z',
    tags: Object.entries(tags).map(([categoryId, valueId]) => ({ categoryId, valueId })),
    photos: [],
    ...extra,
  };
}

const items = [
  card('charizard-ex', { pkmn: 'charizard', rarity: 'ex' }),
  card('charizard-rare', { pkmn: 'charizard', rarity: 'rare' }),
  card('pikachu-common', { pkmn: 'pikachu', rarity: 'common' }),
  card('pikachu-ex', { pkmn: 'pikachu', rarity: 'ex' }),
  card('mystery', {}),
];

const opts = (o: Partial<ViewOptions>): ViewOptions => ({ ...DEFAULT_VIEW_OPTIONS, ...o });
const ids = (sections: ReturnType<typeof applyView>) => sections.map(s => [s.title, s.data.map(i => i.id)]);

test('group by Pokémon, sort by rarity (rarest first) — the motivating example', () => {
  const sections = applyView(items, categories, opts({ groupBy: 'pkmn', sortBy: tagSortKey('rarity'), sortDirection: 'desc' }));

  expect(ids(sections)).toEqual([
    ['Charizard', ['charizard-ex', 'charizard-rare']],
    ['Pikachu', ['pikachu-ex', 'pikachu-common']],
    ['No Pokémon', ['mystery']],
  ]);
});

test('sorting by a tag follows the user-defined order, not the alphabet', () => {
  const [all] = applyView(items, categories, opts({ sortBy: tagSortKey('rarity'), sortDirection: 'asc' }));

  // Common < Rare < EX (alphabetical would put EX first); untagged stays last.
  expect(all.data.map(i => i.id)).toEqual(['pikachu-common', 'charizard-rare', 'charizard-ex', 'pikachu-ex', 'mystery']);
});

test('untagged items sort last in both directions', () => {
  for (const sortDirection of ['asc', 'desc'] as const) {
    const [all] = applyView(items, categories, opts({ sortBy: tagSortKey('rarity'), sortDirection }));
    expect(all.data.at(-1)?.id).toBe('mystery');
  }
});

test('filters OR within a category and AND across categories', () => {
  const sections = applyView(items, categories, opts({ sortBy: 'name', sortDirection: 'asc', filters: { rarity: ['ex', 'rare'], pkmn: ['charizard'] } }));

  expect(sections[0].data.map(i => i.id)).toEqual(['charizard-ex', 'charizard-rare']);
});

test('empty groups are hidden and nothing matching gives no sections', () => {
  const sections = applyView(items, categories, opts({ groupBy: 'rarity', filters: { pkmn: ['pikachu'] } }));
  expect(sections.map(s => s.title)).toEqual(['Common', 'EX']);

  expect(applyView(items, categories, opts({ filters: { pkmn: ['charizard'], rarity: ['common'] } }))).toEqual([]);
});

test('built-in sorts: value puts unknown values last', () => {
  const priced = [card('a', {}, { estimatedValue: 5 }), card('b', {}, { estimatedValue: null }), card('c', {}, { estimatedValue: 50 })];

  expect(applyView(priced, [], opts({ sortBy: 'value', sortDirection: 'desc' }))[0].data.map(i => i.id)).toEqual(['c', 'a', 'b']);
});

test('options referring to deleted categories or values are ignored', () => {
  const stale = opts({ groupBy: 'gone', sortBy: tagSortKey('gone'), filters: { rarity: ['ex', 'deleted'], gone: ['x'] } });

  expect(sanitizeViewOptions(stale, categories)).toEqual(opts({ filters: { rarity: ['ex'] } }));
});

test('tag labels come out in category order', () => {
  expect(tagLabelsFor(items[0], categories)).toEqual(['Charizard', 'EX']);
});
