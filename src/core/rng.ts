export interface Rng {
  next(): number; // [0, 1)
  int(n: number): number; // 0..n-1
  range(a: number, b: number): number; // [a, b)
  logUniform(a: number, b: number): number; // a * (b/a)^u
  normal(): number; // standard normal (Box-Muller)
  pickWeighted<T>(items: readonly T[], weights: readonly number[]): T;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cryptoSource(): () => number {
  const buf = new Uint32Array(256);
  let i = buf.length;
  return () => {
    if (i >= buf.length) {
      crypto.getRandomValues(buf);
      i = 0;
    }
    return buf[i++] / 4294967296;
  };
}

function wrap(src: () => number): Rng {
  const rng: Rng = {
    next: src,
    int: (n) => Math.floor(src() * n),
    range: (a, b) => a + (b - a) * src(),
    logUniform: (a, b) => a * Math.pow(b / a, src()),
    normal: () => {
      const u = 1 - src();
      const v = src();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    pickWeighted: (items, weights) => {
      let total = 0;
      for (const w of weights) total += w;
      let x = src() * total;
      for (let k = 0; k < items.length; k++) {
        x -= weights[k];
        if (x < 0) return items[k];
      }
      return items[items.length - 1];
    }
  };
  return rng;
}

/** Seeded when the page URL has ?seed=N (deterministic replay for QA), else crypto. */
export function createRng(stream: string): Rng {
  const param = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('seed') : null;
  if (param !== null && /^\d+$/.test(param)) {
    let h = Number(param) >>> 0;
    for (let k = 0; k < stream.length; k++) h = Math.imul(h ^ stream.charCodeAt(k), 2654435761) >>> 0;
    return wrap(mulberry32(h));
  }
  return wrap(cryptoSource());
}
