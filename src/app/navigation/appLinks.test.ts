import { pathFromAppLink } from './appLinks';

test.each([
  ['hoardr://posts/p1', '/posts/p1'],
  ['hoardr://users/u_mira', '/users/u_mira'],
  ['hoardr://notifications', '/notifications'],
  ['https://evil.example/posts/p1', null],
  ['hoardr://', null],
])('%s -> %s', (link, path) => {
  expect(pathFromAppLink(link)).toBe(path);
});
