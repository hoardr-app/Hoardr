import { findWant, normalizeTitle } from './api';
import { want } from './testing';

test.each([
  ['Pokémon TCG: Obsidian Flames', 'pokemon tcg obsidian flames'],
  ['  X-Wing   Starfighter!! ', 'x wing starfighter'],
  ['Charizard — Base Set 4/102', 'charizard base set 4 102'],
])('normalizeTitle(%j) is %j', (title, normalized) => {
  expect(normalizeTitle(title)).toBe(normalized);
});

test('findWant matches catalog wants by entry and free-text wants by normalised title, like the server', () => {
  const falcon = want('w1', { title: 'Millennium Falcon' });
  const etb = want('w2', { title: 'Obsidian Flames ETB', catalogItemId: 'cat_etb' });

  expect(findWant([falcon, etb], { title: 'millennium  falcon!' })).toBe(falcon);
  expect(findWant([falcon, etb], { catalogItemId: 'cat_etb', title: 'anything' })).toBe(etb);
  // A catalog item never counts as the free-text want with the same title, and vice versa.
  expect(findWant([falcon, etb], { catalogItemId: 'cat_falcon', title: 'Millennium Falcon' })).toBeUndefined();
  expect(findWant([falcon, etb], { title: 'Obsidian Flames ETB' })).toBeUndefined();
});
