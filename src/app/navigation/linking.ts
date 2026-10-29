import { getStateFromPath as defaultGetStateFromPath, type LinkingOptions } from '@react-navigation/native';
import { env } from '@shared/config/env';
import type { RootStackParamList } from './RootNavigator';

// Short links the server sends (notification links) for screens whose real
// path has parameters: hoardr://matches opens Discover on its Matches segment.
const PATH_ALIASES: Record<string, string> = {
  matches: 'discover/matches',
  wishlist: 'discover/wants',
};

// Share links are https URLs (https://hoardr.app/c/<token>): their origin is
// a linking prefix, and their path ("c/<token>") becomes "share/<token>".
const [, SHARE_ORIGIN, sharePath = ''] = env.shareLinkBaseUrl.match(/^(https?:\/\/[^/]+)(\/.*)?$/) ?? [];
const SHARE_PATH = sharePath.replace(/^\/+/, '');

/** Rewrites an alias path ("/matches?x=1") to the real one ("/discover/matches?x=1"); other paths pass through. */
export function resolvePathAlias(path: string): string {
  const [pathname, query] = path.replace(/^\/+/, '').split('?');
  const clean = pathname.replace(/\/+$/, '');
  let target = PATH_ALIASES[clean];
  if (!target && SHARE_PATH && clean.startsWith(`${SHARE_PATH}/`)) {
    target = `share/${clean.slice(SHARE_PATH.length + 1)}`;
  }
  if (!target) return path;
  return `/${target}${query !== undefined ? `?${query}` : ''}`;
}

// Needed for shareable collection links, trade invites, and push-notification
// routing (see docs/FRONTEND_PLAN.md §1.7).
export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['hoardr://', ...(SHARE_ORIGIN ? [SHARE_ORIGIN] : [])],
  config: {
    screens: {
      Main: {
        screens: {
          Feed: 'feed',
          Discover: 'discover/:segment?',
          Collection: 'collection',
          Trades: 'trades',
          Profile: 'profile',
        },
      },
      CollectionForm: 'collections/new',
      CollectionDetail: 'collections/:collectionId',
      ItemDetail: 'items/:itemId',
      UserProfile: 'users/:userId',
      PostDetail: 'posts/:postId',
      TradeDetail: 'trades/:tradeId',
      Notifications: 'notifications',
      BadgeDetail: 'badges/:badgeId',
      GroupDetail: 'groups/:groupId',
      EventDetail: 'events/:eventId',
      SharedCollection: 'share/:token',
      Auth: {
        screens: {
          Login: 'login',
          Signup: 'signup',
        },
      },
    },
  },
  getStateFromPath: (path, options) => defaultGetStateFromPath(resolvePathAlias(path), options),
};
