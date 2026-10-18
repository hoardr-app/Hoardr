import { i18n } from '@shared/i18n';
import type { Item } from './api';
import { CONDITION_GRADES } from './conditionGrades';
import type { TagCategory } from './tagsApi';

// Client-side grouping/sorting/filtering of one collection's items. Fine
// while a collection's items are fetched in one page; once item lists are
// paginated this has to move server-side (query params on GET .../items).

export type BuiltInSort = 'newest' | 'name' | 'value' | 'condition';
/** A built-in field, or `tag:<categoryId>` to sort by that category's value order. */
export type SortKey = BuiltInSort | `tag:${string}`;
export type SortDirection = 'asc' | 'desc';

export type ViewOptions = {
  /** categoryId, or null for one flat list. */
  groupBy: string | null;
  sortBy: SortKey;
  sortDirection: SortDirection;
  /** categoryId -> allowed valueIds. Within a category values are OR'd; across categories AND'd. */
  filters: Record<string, string[]>;
};

export const DEFAULT_VIEW_OPTIONS: ViewOptions = { groupBy: null, sortBy: 'newest', sortDirection: 'desc', filters: {} };

export type ItemSection = { key: string; title: string | null; data: Item[] };

export const BUILT_IN_SORTS: readonly BuiltInSort[] = ['newest', 'name', 'value', 'condition'];

/** Display name of a built-in sort field, e.g. "Date added" (looked up when called, so it's in the current language). */
export function builtInSortLabel(sort: BuiltInSort): string {
  return i18n.t(`collections:view.sortFields.${sort}`);
}

export function tagSortKey(categoryId: string): SortKey {
  return `tag:${categoryId}`;
}

function categoryIdOf(sortBy: SortKey): string | null {
  return sortBy.startsWith('tag:') ? sortBy.slice(4) : null;
}

/** Drops references to categories/values that no longer exist (e.g. deleted since the options were saved). */
export function sanitizeViewOptions(options: ViewOptions, categories: TagCategory[]): ViewOptions {
  const byId = new Map(categories.map(c => [c.id, c]));
  const sortCategory = categoryIdOf(options.sortBy);
  const filters: Record<string, string[]> = {};
  for (const [categoryId, valueIds] of Object.entries(options.filters)) {
    const category = byId.get(categoryId);
    const kept = category ? valueIds.filter(id => category.values.some(v => v.id === id)) : [];
    if (kept.length) filters[categoryId] = kept;
  }
  return {
    groupBy: options.groupBy && byId.has(options.groupBy) ? options.groupBy : null,
    sortBy: sortCategory && !byId.has(sortCategory) ? DEFAULT_VIEW_OPTIONS.sortBy : options.sortBy,
    sortDirection: options.sortDirection,
    filters,
  };
}

function tagValueId(item: Item, categoryId: string): string | undefined {
  return item.tags?.find(t => t.categoryId === categoryId)?.valueId;
}

const CONDITION_RANK = new Map(CONDITION_GRADES.map((g, i) => [g.value, i]));

/**
 * Returns a comparator. "Missing" values (no estimated value, no tag in the
 * sort category) always sort last regardless of direction — users looking
 * for "rarest first" don't want untagged items on top.
 */
function comparator(sortBy: SortKey, direction: SortDirection, categories: TagCategory[]) {
  const sign = direction === 'asc' ? 1 : -1;
  const byTitle = (a: Item, b: Item) => a.title.localeCompare(b.title);

  const rankOf = (item: Item): number | null => {
    const categoryId = categoryIdOf(sortBy);
    if (categoryId) {
      const category = categories.find(c => c.id === categoryId);
      const valueId = tagValueId(item, categoryId);
      return category?.values.find(v => v.id === valueId)?.position ?? null;
    }
    switch (sortBy) {
      case 'newest':
        return Date.parse(item.createdAt);
      case 'value':
        return item.estimatedValue ?? null;
      case 'condition':
        return item.conditionGrade ? CONDITION_RANK.get(item.conditionGrade) ?? null : null;
      default:
        return null;
    }
  };

  return (a: Item, b: Item) => {
    if (sortBy === 'name') return sign * byTitle(a, b) || a.id.localeCompare(b.id);
    const ra = rankOf(a);
    const rb = rankOf(b);
    if (ra === null || rb === null) {
      if (ra !== rb) return ra === null ? 1 : -1;
      return byTitle(a, b);
    }
    return sign * (ra - rb) || byTitle(a, b);
  };
}

function matchesFilters(item: Item, filters: ViewOptions['filters']) {
  return Object.entries(filters).every(([categoryId, valueIds]) => {
    if (valueIds.length === 0) return true;
    const valueId = tagValueId(item, categoryId);
    return valueId !== undefined && valueIds.includes(valueId);
  });
}

/** Filter, then sort, then group (sections follow the group category's value order; untagged last). */
export function applyView(items: Item[], categories: TagCategory[], rawOptions: ViewOptions): ItemSection[] {
  const options = sanitizeViewOptions(rawOptions, categories);
  const visible = items.filter(item => matchesFilters(item, options.filters));
  visible.sort(comparator(options.sortBy, options.sortDirection, categories));

  const groupCategory = categories.find(c => c.id === options.groupBy);
  if (!groupCategory) {
    return visible.length ? [{ key: 'all', title: null, data: visible }] : [];
  }

  const sections: ItemSection[] = [...groupCategory.values]
    .sort((a, b) => a.position - b.position)
    .map(value => ({
      key: value.id,
      title: value.label,
      data: visible.filter(item => tagValueId(item, groupCategory.id) === value.id),
    }));
  sections.push({
    key: 'untagged',
    title: i18n.t('collections:view.untagged', { category: groupCategory.name }),
    data: visible.filter(item => tagValueId(item, groupCategory.id) === undefined),
  });
  return sections.filter(s => s.data.length > 0);
}

export function activeFilterCount(options: ViewOptions): number {
  return Object.values(options.filters).reduce((n, ids) => n + ids.length, 0);
}

/** Labels of an item's tags, in category order — for compact display in lists. */
export function tagLabelsFor(item: Item, categories: TagCategory[]): string[] {
  return categories.flatMap(category => {
    const valueId = tagValueId(item, category.id);
    const value = category.values.find(v => v.id === valueId);
    return value ? [value.label] : [];
  });
}
