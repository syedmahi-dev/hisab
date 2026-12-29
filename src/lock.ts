// Pure TypeScript offline PIN hashing for local app lock (zero native deps, runs in node --test).
// Note: for a 4-digit local privacy lock with no cloud sync, salted multi-round mixing keeps
// the PIN out of plaintext SQLite storage.

function fnvRound(input: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function makeSalt(): string {
  const t = Date.now().toString(16);
  const r = Math.floor(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, '0');
  return `${t}${r}`;
}

export function hashPin(pin: string, salt: string): string {
  let a = fnvRound(`${salt}:${pin}:0`, 0x811c9dc5);
  let b = fnvRound(`${pin}:${salt}:1`, 0x9e3779b9);
  for (let i = 0; i < 64; i += 1) {
    a = fnvRound(`${a.toString(16)}:${b.toString(16)}:${salt}:${i}`, a ^ 0x85ebca6b);
    b = fnvRound(`${b.toString(16)}:${a.toString(16)}:${pin}:${i}`, b ^ 0xc2b2ae35);
  }
  const digest = a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
  return `${salt}:${digest}`;
}

export function verifyPin(pin: string, stored: string | null): boolean {
  if (!stored || !/^\d{4}$/.test(pin)) return false;
  const cut = stored.indexOf(':');
  if (cut <= 0) return false;
  const salt = stored.slice(0, cut);
  const expected = hashPin(pin, salt);
  if (expected.length !== stored.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ stored.charCodeAt(i);
  }
  return diff === 0;
}
