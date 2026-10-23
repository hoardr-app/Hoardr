import { withMyReaction } from './api';

const none = { like: 0, love: 0, fire: 0, wow: 0 };

test('adding a first reaction', () => {
  expect(withMyReaction({ reactionCounts: none, myReaction: null }, 'fire')).toEqual({
    reactionCounts: { ...none, fire: 1 },
    myReaction: 'fire',
  });
});

test('switching reactions moves your count', () => {
  expect(withMyReaction({ reactionCounts: { ...none, like: 3, wow: 1 }, myReaction: 'like' }, 'wow')).toEqual({
    reactionCounts: { ...none, like: 2, wow: 2 },
    myReaction: 'wow',
  });
});

test('removing never goes below zero', () => {
  expect(withMyReaction({ reactionCounts: none, myReaction: 'love' }, null)).toEqual({ reactionCounts: none, myReaction: null });
});
