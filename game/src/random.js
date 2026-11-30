// Seeded RNG for EMBERFALL: deterministic worlds so ?shot=&seed= renders
// the same frame every time. Mulberry32, small and fast.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from a rng function. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one element of an array with a rng function. */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}
