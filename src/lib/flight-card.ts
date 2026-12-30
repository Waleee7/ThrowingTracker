'use client';

// PR Flight card — one 1080x1920 frame of the PR celebration at time t. The
// screen, the shared picture and the shared video all draw this same frame.

import { EVENT_COLORS, sectorAngleForEvent } from '@/lib/constants';
import { drawLogoMark, fitText, resolveFamily } from '@/lib/share-card';
import { formatDistance, metersToFeet, type DistanceUnit } from '@/lib/units';
import {
  LAND_AT, arcHeight, comparisonLine, flightProgress, landmarkFor, makeCamera, reveal, type Point,
} from '@/lib/flight';

export const CARD_W = 1080;
export const CARD_H = 1920;

export interface FlightCardData {
  eventId: string;
  eventName: string;
  /** Local 'YYYY-MM-DD'. */
  date: string;
  mark: number; // metres
  previousBest: number | null; // metres
  unit: DistanceUnit;
  athlete?: string;
}

export interface CardFonts { display: string; mono: string; sans: string }

export async function loadCardFonts(): Promise<CardFonts> {
  try { await document.fonts?.ready; } catch { /* draw with what we have */ }
  return {
    display: resolveFamily('--font-display', 'Anton, sans-serif'),
    mono: resolveFamily('--font-mono', 'monospace'),
    sans: resolveFamily('--font-sans', 'sans-serif'),
  };
}

const INK = '#0A0A0B';
const FG = '#FFFFFF';
const LIME = '#C8FF00';
const MARGIN = 72;

type Photo = { source: CanvasImageSource; width: number; height: number };

export function drawFlightCard(
  ctx: CanvasRenderingContext2D, d: FlightCardData, fonts: CardFonts, t: number, photo?: Photo | null,
): void {
  const hue = EVENT_COLORS[d.eventId] ?? '#FF5A1F';
  const p = flightProgress(t);
  const landed = p >= 1;

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawBackground(ctx, hue, photo);
  drawScene(ctx, d, fonts, t, p, hue, !!photo);

  // Brand
  ctx.fillStyle = FG;
  ctx.font = `600 34px ${fonts.mono}`;
  ctx.fillText('THROWINGTRACKER', MARGIN, 132);
  drawLogoMark(ctx, CARD_W - MARGIN - 96, 62, 96);

  // Kicker and the mark, which counts up with the flight and lands exactly.
  ctx.fillStyle = landed ? LIME : hue;
  ctx.font = `600 46px ${fonts.mono}`;
  ctx.fillText(`${landed ? 'NEW PR' : 'IN THE AIR'} · ${d.eventName.toUpperCase()}`, MARGIN, 300);
  const final = formatDistance(d.mark, d.unit);
  const px = fitText(ctx, final, fonts.display, 270, CARD_W - MARGIN * 2);
  ctx.font = `400 ${px}px ${fonts.display}`;
  ctx.fillStyle = FG;
  ctx.fillText(landed ? final : formatDistance(d.mark * p, d.unit), MARGIN, 330 + px);

  // What it beat
  if (d.previousBest !== null && landed) {
    ctx.globalAlpha = reveal(t, LAND_AT + 0.2);
    ctx.fillStyle = LIME;
    ctx.font = `600 42px ${fonts.mono}`;
    ctx.fillText(`+${formatDistance(d.mark - d.previousBest, d.unit)} on my old best`, MARGIN, 330 + px + 76);
    ctx.globalAlpha = 1;
  }
  const line = comparisonLine(d.mark);
  if (line) {
    ctx.globalAlpha = reveal(t, LAND_AT + 0.7);
    ctx.fillStyle = FG;
    const size = fitText(ctx, line, fonts.sans, 58, CARD_W - MARGIN * 2, '700');
    ctx.font = `700 ${size}px ${fonts.sans}`;
    ctx.fillText(line, MARGIN, 1500);
    ctx.globalAlpha = 1;
  }

  // Athlete, date, address
  const name = d.athlete?.trim();
  if (name) {
    const size = fitText(ctx, name.toUpperCase(), fonts.display, 92, CARD_W - MARGIN * 2);
    ctx.font = `400 ${size}px ${fonts.display}`;
    ctx.fillStyle = FG;
    ctx.fillText(name.toUpperCase(), MARGIN, 1690);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = `500 34px ${fonts.mono}`;
  const when = new Date(`${d.date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  ctx.fillText(when, MARGIN, 1756);
  ctx.fillText('throwing-tracker.vercel.app', MARGIN, 1812);
  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D, hue: string, photo?: Photo | null) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  if (photo && photo.width > 0 && photo.height > 0) {
    const k = Math.max(CARD_W / photo.width, CARD_H / photo.height);
    const w = photo.width * k, h = photo.height * k;
    ctx.drawImage(photo.source, (CARD_W - w) / 2, (CARD_H - h) / 2, w, h);
    // Dark at the top and bottom so the words stay readable on any picture.
    const g = ctx.createLinearGradient(0, 0, 0, CARD_H);
    g.addColorStop(0, 'rgba(10,10,11,0.86)');
    g.addColorStop(0.34, 'rgba(10,10,11,0.58)');
    g.addColorStop(0.55, 'rgba(10,10,11,0.34)');
    g.addColorStop(0.74, 'rgba(10,10,11,0.72)');
    g.addColorStop(1, 'rgba(10,10,11,0.94)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    return;
  }
  // Stadium light falling on the landing area, in the event's own colour.
  const g = ctx.createRadialGradient(CARD_W / 2, 1080, 40, CARD_W / 2, 1080, 820);
  g.addColorStop(0, hue + '38');
  g.addColorStop(1, hue + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
}

function trace(ctx: CanvasRenderingContext2D, pts: Point[]) {
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
}

function drawScene(
  ctx: CanvasRenderingContext2D, d: FlightCardData, fonts: CardFonts, t: number, p: number, hue: string, onPhoto: boolean,
) {
  const reach = Math.max(d.mark, d.previousBest ?? 0) * 1.1;
  const half = (sectorAngleForEvent(d.eventId) / 2) * (Math.PI / 180);
  const cam = makeCamera(d.eventId, d.mark, reach, half);
  const at = (r: number, a: number, up = 0) => cam(r * Math.sin(a), up, r * Math.cos(a));
  const arc = (r: number, a0 = -half, a1 = half) =>
    Array.from({ length: 33 }, (_, i) => at(r, a0 + ((a1 - a0) * i) / 32));
  const drawn = reveal(t, 0, 0.6);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Landing sector
  trace(ctx, [cam(0, 0, 0), ...arc(reach * drawn)]);
  ctx.closePath();
  ctx.fillStyle = onPhoto ? 'rgba(10,10,11,0.42)' : 'rgba(255,255,255,0.05)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  for (const side of [-half, half]) { trace(ctx, [cam(0, 0, 0), at(reach * drawn, side)]); ctx.stroke(); }

  // Distance rings: every 5 or 10 metres, or every 10, 25 or 50 feet.
  const perUnit = d.unit === 'ft' ? 0.3048 : 1;
  const step = (d.unit === 'ft' ? [10, 25, 50] : [2, 5, 10, 20]).find((s) => (reach / perUnit) / s <= 6) ?? 50;
  ctx.font = `500 27px ${fonts.mono}`;
  for (let u = step; u * perUnit < reach * drawn; u += step) {
    const r = u * perUnit;
    trace(ctx, arc(r));
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (Math.abs(r - d.mark) < reach * 0.05) continue;
    if (r > d.mark * 0.75) continue; // a label out here would sit on the flight line
    const q = at(r, -half);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.textAlign = 'right';
    ctx.fillText(d.unit === 'ft' ? `${u}'` : `${u} m`, q.x - 8, q.y - 14);
    ctx.textAlign = 'left';
  }

  // The landmark, laid out to scale beside the sector
  const lm = landmarkFor(d.mark);
  if (lm) {
    const a = reveal(t, LAND_AT + 0.7, 0.7);
    if (a > 0) {
      const off = reach * 0.045;
      const side = (r: number, extra: number) => cam(r * Math.sin(half) + off + extra, 0, r * Math.cos(half));
      trace(ctx, [side(0, 0), side(lm.meters * a, 0), side(lm.meters * a, reach * 0.03), side(0, reach * 0.03)]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fill();
    }
  }

  // Old best
  if (d.previousBest !== null && drawn >= 1) {
    trace(ctx, arc(d.previousBest));
    ctx.setLineDash([14, 14]);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The flight: ground shadow, trail, then the implement itself
  if (t <= 0) return;
  const steps = Math.max(2, Math.ceil(64 * p));
  const path = Array.from({ length: steps + 1 }, (_, i) => (p * i) / steps);
  trace(ctx, path.map((k) => cam(0, 0, d.mark * k)));
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 8;
  ctx.stroke();
  const air = path.map((k) => cam(0, arcHeight(d.eventId, d.mark, k), d.mark * k));
  // A faint curtain from the flight down to the grass, so the height reads.
  trace(ctx, [...air, ...path.map((k) => cam(0, 0, d.mark * k)).reverse()]);
  ctx.closePath();
  ctx.fillStyle = hue + '2E';
  ctx.fill();
  trace(ctx, air);
  ctx.strokeStyle = hue;
  ctx.lineWidth = 11;
  ctx.stroke();

  if (p >= 1) {
    // The new line on the field
    const a = reveal(t, LAND_AT, 0.5);
    trace(ctx, arc(d.mark, -half * a, half * a));
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 9;
    ctx.stroke();
    const hit = cam(0, 0, d.mark), ring = reveal(t, LAND_AT, 0.8);
    ctx.strokeStyle = `rgba(200,255,0,${0.8 * (1 - ring)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(hit.x, hit.y, 24 + 150 * ring, 10 + 60 * ring, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawImplement(ctx, d, cam, p, hue);
}

/** Each event throws its own shape. Sizes are drawn large so they read on a phone. */
function drawImplement(
  ctx: CanvasRenderingContext2D, d: FlightCardData, cam: ReturnType<typeof makeCamera>, p: number, hue: string,
) {
  const pos = (k: number) => cam(0, arcHeight(d.eventId, d.mark, k), d.mark * k);
  const q = pos(p), before = pos(Math.max(0, p - 0.02)), after = pos(Math.min(1, p + 0.02));
  const size = 24;
  ctx.save();
  ctx.translate(q.x, q.y);
  ctx.fillStyle = FG;
  ctx.strokeStyle = FG;
  if (d.eventId === 'discus') {
    ctx.rotate(Math.atan2(after.y - before.y, after.x - before.x));
    ctx.beginPath(); ctx.ellipse(0, 0, size * 1.5, size * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hue;
    ctx.beginPath(); ctx.ellipse(0, 0, size * 0.55, size * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  } else if (d.eventId === 'javelin') {
    ctx.rotate(Math.atan2(after.y - before.y, after.x - before.x));
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-size * 2.6, 0); ctx.lineTo(size * 2.6, 0); ctx.stroke();
  } else {
    if (d.eventId === 'hammer' || d.eventId === 'weight-throw') {
      const len = d.eventId === 'hammer' ? 4 : 1.9;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(size * len * 0.35, size * len); ctx.stroke();
      ctx.beginPath(); ctx.arc(size * len * 0.35, size * len + size * 0.35, size * 0.38, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}

/** The video type this browser can record, or null when it can't. MP4 first, because phones share it best. */
export function videoType(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  return ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}
