// Client-generated ids (UUID v4), so things created offline can be referenced
// before the server has seen them (see mock-server/openapi.yaml, `id` on the
// create requests). Hermes has no crypto.randomUUID; use getRandomValues when
// a polyfill provides it, else Math.random. These ids aren't secrets — the
// server checks ownership on every request — they only need to be unique.

function randomBytes(count: number): number[] {
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoObj?.getRandomValues) {
    return Array.from(cryptoObj.getRandomValues(new Uint8Array(count)));
  }
  return Array.from({ length: count }, () => Math.floor(Math.random() * 256));
}

export function uuidv4(): string {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = b.map(x => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
