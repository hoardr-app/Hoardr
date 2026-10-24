// Test fixtures for feed data (not used by the app).
import type { Post } from './api';

/** A post by Mira from 5 minutes ago, with no reactions/comments unless overridden. */
export const post = (id: string, extra: Partial<Post> = {}): Post => ({
  id,
  author: { id: 'u_mira', displayName: 'Mira K.', avatarUrl: null },
  text: `Post ${id}`,
  photo: null,
  item: null,
  reactionCounts: { like: 0, love: 0, fire: 0, wow: 0 },
  myReaction: null,
  commentCount: 0,
  createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
  ...extra,
});
