export function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function smoothstep(a, b, x) {
  const t = clamp((x-a)/(b-a), 0, 1);
  return t*t*(3-2*t);
}
export function hash3(x,y,z,seed=1) {
  const n = Math.sin(x*127.1 + y*311.7 + z*74.7 + seed*19.19)*43758.5453;
  return (n - Math.floor(n))*2-1;
}
