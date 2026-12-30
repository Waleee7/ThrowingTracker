import { describe, expect, it } from 'vitest';
import { FLIGHT_SECONDS, LANDMARKS, LAND_AT, LAUNCH_AT, SCENE, arcHeight, comparisonLine, flightProgress, landmarkFor, makeCamera, reveal } from './flight';

describe('landmarkFor', () => {
  it('picks the longest landmark that was actually beaten', () => {
    expect(comparisonLine(20)).toBe('Longer than a bowling lane');
    expect(comparisonLine(55)).toBe('Longer than an Olympic pool');
    for (let m = 1; m < 110; m += 0.37) {
      const l = landmarkFor(m);
      if (l) expect(l.meters).toBeLessThan(m);
      expect(LANDMARKS.some((o) => o.meters < m && o.meters > (l?.meters ?? 0))).toBe(false);
    }
  });
  it('never claims "longer" for a tie or a short throw', () => {
    expect(landmarkFor(18.29)?.name).toBe('a semi trailer');
    expect(comparisonLine(5)).toBeNull();
  });
});

describe('timeline', () => {
  it('starts on the ground and lands exactly on the mark', () => {
    expect(flightProgress(0)).toBe(0);
    expect(flightProgress(LAUNCH_AT)).toBe(0);
    expect(flightProgress(LAND_AT)).toBe(1);
    expect(flightProgress(99)).toBe(1);
    expect(arcHeight('discus', 50, 1)).toBeCloseTo(0);
    expect(arcHeight('discus', 50, 0.5)).toBeGreaterThan(arcHeight('discus', 50, 0.1));
  });
  it('has every element fully shown by the last frame', () => {
    expect(reveal(FLIGHT_SECONDS, LAND_AT + 0.7, 0.7)).toBe(1);
  });
});

describe('makeCamera', () => {
  const half = (34.92 / 2) * (Math.PI / 180);
  it('keeps the whole flight and field inside its space, for every event and distance', () => {
    for (const ev of ['shot-put', 'discus', 'hammer', 'weight-throw', 'javelin']) for (const m of [1, 4, 12, 23, 60, 95]) {
      const c = makeCamera(ev, m, m * 1.1, half);
      for (let k = 0; k <= 1.0001; k += 0.05) {
        for (const q of [c(0, arcHeight(ev, m, k), m * k), c(-m * Math.sin(half), 0, m * Math.cos(half)), c(m * Math.sin(half), 0, m * Math.cos(half))]) {
          expect(q.x).toBeGreaterThanOrEqual(SCENE.x - 0.01); expect(q.x).toBeLessThanOrEqual(SCENE.x + SCENE.w + 0.01);
          expect(q.y).toBeGreaterThanOrEqual(SCENE.y - 0.01); expect(q.y).toBeLessThanOrEqual(SCENE.y + SCENE.h + 0.01);
        }
      }
    }
  });
  it('shows height as up, and a longer throw as further along', () => {
    const c = makeCamera('discus', 50, 55, half);
    expect(c(0, 10, 25).y).toBeLessThan(c(0, 0, 25).y);
    for (let z = 1; z < 55; z++) expect(c(0, 0, z).x).toBeGreaterThan(c(0, 0, z - 1).x);
  });
});
