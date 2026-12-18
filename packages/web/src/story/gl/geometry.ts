export function hash3(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function fibonacciSphere(i: number, n: number, r: number): [number, number, number] {
  const g = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - (i / Math.max(1, n - 1)) * 2;
  const rr = Math.sqrt(Math.max(0, 1 - y * y));
  const t = g * i;
  return [Math.cos(t) * rr * r, y * r, Math.sin(t) * rr * r];
}

export interface MorphSwarmBuffers {
  pos: Float32Array;
  aRing: Float32Array;
  aGalaxy: Float32Array;
  aVortex: Float32Array;
  aSeed: Float32Array;
}

export function buildMorphSwarmBuffers(
  count: number,
  sampleRingPoint: (index: number) => [number, number, number],
): MorphSwarmBuffers {
  const pos = new Float32Array(count * 3);
  const aRing = new Float32Array(count * 3);
  const aGalaxy = new Float32Array(count * 3);
  const aVortex = new Float32Array(count * 3);
  const aSeed = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const [sx, sy, sz] = fibonacciSphere(i, count, 1.55);
    pos[i3] = sx;
    pos[i3 + 1] = sy;
    pos[i3 + 2] = sz;

    const [rx, ry, rz] = sampleRingPoint(i);
    aRing[i3] = rx;
    aRing[i3 + 1] = ry;
    aRing[i3 + 2] = rz;

    const arm = i % 3;
    const frac = i / Math.max(1, count);
    const rad = Math.pow(frac, 0.72) * 14.5 + 0.35;
    const ang = arm * ((Math.PI * 2) / 3) + frac * 5.4 + (hash3(i * 1.13) - 0.5) * 0.45;
    aGalaxy[i3] = Math.cos(ang) * rad;
    aGalaxy[i3 + 1] = (hash3(i * 2.17) - 0.5) * (1.2 + frac * 0.8);
    aGalaxy[i3 + 2] = Math.sin(ang) * rad * 0.72;

    const vr = 0.65 + (i % 64) * 0.05;
    const va = frac * Math.PI * 16;
    aVortex[i3] = Math.cos(va) * vr;
    aVortex[i3 + 1] = Math.sin(va) * vr;
    aVortex[i3 + 2] = -frac * 28.0;

    aSeed[i] = hash3(i * 3.71);
  }

  return { pos, aRing, aGalaxy, aVortex, aSeed };
}

export const PROCEDURAL_TURB_GLSL = `
float npHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float npNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(npHash(i + vec3(0,0,0)), npHash(i + vec3(1,0,0)), f.x),
        mix(npHash(i + vec3(0,1,0)), npHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(npHash(i + vec3(0,0,1)), npHash(i + vec3(1,0,1)), f.x),
        mix(npHash(i + vec3(0,1,1)), npHash(i + vec3(1,1,1)), f.x), f.y),
    f.z
  ) * 2.0 - 1.0;
}
`;
