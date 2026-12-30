// PR Flight — the numbers behind the PR celebration. Pure and DOM-free: ground
// distances are to scale; the height of the arc is an illustration.

/** Real things with a known, fixed length (metres). Names read after "Longer than". */
export const LANDMARKS: ReadonlyArray<{ name: string; meters: number }> = [
  { name: 'a soccer goal', meters: 7.32 },              // 24 ft
  { name: 'the width of a volleyball court', meters: 9 },
  { name: 'a school bus', meters: 12.19 },              // 40 ft
  { name: 'a pickleball court', meters: 13.41 },        // 44 ft
  { name: 'a semi trailer', meters: 16.15 },            // 53 ft
  { name: 'a bowling lane', meters: 18.29 },            // 60 ft, foul line to head pin
  { name: 'a tennis court', meters: 23.77 },            // 78 ft
  { name: 'a pro basketball court', meters: 28.65 },    // 94 ft
  { name: 'a space shuttle', meters: 37.24 },           // orbiter, 122 ft
  { name: 'the width of a football field', meters: 48.77 }, // 160 ft
  { name: 'an Olympic pool', meters: 50 },
  { name: 'an NHL rink', meters: 60.96 },               // 200 ft
  { name: 'a football field, goal line to goal line', meters: 91.44 },
];

/** The longest landmark this throw beat, or null for marks shorter than all of them. */
export function landmarkFor(meters: number): { name: string; meters: number } | null {
  let best: { name: string; meters: number } | null = null;
  for (const l of LANDMARKS) if (l.meters < meters && (!best || l.meters > best.meters)) best = l;
  return best;
}

/** "Longer than a bowling lane" */
export function comparisonLine(meters: number): string | null {
  const l = landmarkFor(meters);
  return l ? `Longer than ${l.name}` : null;
}

// Timeline, in seconds.
export const LAUNCH_AT = 0.6;
export const LAND_AT = 2.9;
export const FLIGHT_SECONDS = 5;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** 0 before launch, 1 once landed. Ground speed is constant, as it nearly is in the air. */
export function flightProgress(t: number): number {
  return clamp01((t - LAUNCH_AT) / (LAND_AT - LAUNCH_AT));
}

/** 0 to 1 over `length` seconds from `start`, easing out. */
export function reveal(t: number, start: number, length = 0.45): number {
  return 1 - Math.pow(1 - clamp01((t - start) / length), 3);
}

const LAUNCH_DEG: Record<string, number> = { 'shot-put': 37, discus: 35, hammer: 42, 'weight-throw': 41, javelin: 34 };

/** Height of the drawn arc (metres) at progress p. */
export function arcHeight(eventId: string, meters: number, p: number): number {
  const peak = (meters * Math.tan(((LAUNCH_DEG[eventId] ?? 38) * Math.PI) / 180)) / 4;
  return 4 * peak * p * (1 - p) + 1.6 * (1 - p);
}

/** Where the flight sits on the 1080x1920 card, below the headline and above the words. */
export const SCENE = { x: 72, y: 730, w: 936, h: 690 } as const;

export type Point = { x: number; y: number };
type Vec = [number, number, number];

/**
 * A camera up in the stand beside the circle, so the height of the flight shows.
 * Metres in (x right, up, z downfield), pixels out. Everything that gets drawn
 * (sector, landmark strip, whole arc) is fitted inside SCENE.
 */
export function makeCamera(eventId: string, mark: number, reach: number, halfAngle: number) {
  const eye: Vec = [1.05 * reach, 0.62 * reach, -0.12 * reach], look: Vec = [0, 0, 0.55 * reach];
  const norm = (v: Vec): Vec => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const fwd = norm([look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]]);
  const right = norm([fwd[2], 0, -fwd[0]]);
  const up: Vec = [fwd[1] * right[2] - fwd[2] * right[1], fwd[2] * right[0] - fwd[0] * right[2], fwd[0] * right[1] - fwd[1] * right[0]];
  const flat = (x: number, y: number, z: number): Point => {
    const v: Vec = [x - eye[0], y - eye[1], z - eye[2]], depth = dot(v, fwd);
    return { x: dot(v, right) / depth, y: -dot(v, up) / depth };
  };
  const must: Point[] = [flat(0, 0, 0), flat(0.1 * reach, 0, 0)];
  for (let i = 0; i <= 20; i++) {
    const a = -halfAngle + (halfAngle * i) / 10, k = i / 20;
    must.push(flat(reach * Math.sin(a), 0, reach * Math.cos(a)), flat(0, arcHeight(eventId, mark, k), mark * k));
  }
  const x0 = Math.min(...must.map((q) => q.x)), x1 = Math.max(...must.map((q) => q.x));
  const y0 = Math.min(...must.map((q) => q.y)), y1 = Math.max(...must.map((q) => q.y));
  const k = Math.min(SCENE.w / (x1 - x0), SCENE.h / (y1 - y0));
  const ox = SCENE.x + (SCENE.w - (x1 - x0) * k) / 2, oy = SCENE.y + (SCENE.h - (y1 - y0) * k) / 2;
  return (x: number, height: number, z: number): Point => {
    const q = flat(x, height, z);
    return { x: ox + (q.x - x0) * k, y: oy + (q.y - y0) * k };
  };
}
