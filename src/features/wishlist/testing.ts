// Test fixtures for wishlist data (not used by the app).
import type { CatalogItem, WishlistEntry } from './api';

export const want = (id: string, extra: Partial<WishlistEntry> = {}): WishlistEntry => ({
  id,
  catalogItemId: null,
  catalogItem: null,
  title: `Want ${id}`,
  priority: 'normal',
  notes: null,
  matchCount: 0,
  createdAt: '2026-10-01T00:00:00Z',
  ...extra,
});

export const catalogItem = (id: string, name: string): CatalogItem => ({ id, source: 'bricklink', name, imageUrl: null, estimatedValue: null, metadata: {} });
