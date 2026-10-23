import { linking } from './linking';

/**
 * Notifications (in-app and push) carry an app link like
 * "hoardr://posts/123". Returns the in-app path ("/posts/123") to hand to
 * React Navigation's linkTo, or null for anything that isn't one of our links
 * — links come from the server, so never follow arbitrary URLs.
 */
export function pathFromAppLink(link: string): string | null {
  const prefix = linking.prefixes.find(p => link.startsWith(p));
  if (!prefix) return null;
  const path = link.slice(prefix.length).replace(/^\/+/, '');
  return path ? `/${path}` : null;
}
