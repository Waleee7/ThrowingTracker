'use client';

// PR Flight — the throw flies down the sector, passes the old best and lands on
// the new mark. What plays on screen is the same card that gets shared.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDistance, type DistanceUnit } from '@/lib/units';
import { shareBlob } from '@/lib/share-card';
import { CARD_H, CARD_W, canvasToPng, drawFlightCard, loadCardFonts, videoType, type CardFonts, type FlightCardData } from '@/lib/flight-card';
import { FLIGHT_SECONDS, comparisonLine } from '@/lib/flight';
import { haptic, prefersReducedMotion } from '@/lib/haptics';

interface PRAlertProps {
  eventId: string;
  eventName: string;
  date: string;
  newMark: number;
  previousBest: number | null;
  distanceUnit: DistanceUnit;
  athleteName?: string;
  onClose: () => void;
}

type Photo = { source: CanvasImageSource; width: number; height: number };
const MAX_CLIP_SECONDS = 600;

export default function PRAlert({ eventId, eventName, date, newMark, previousBest, distanceUnit, athleteName, onClose }: PRAlertProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<Photo | null>(null);
  const clipRef = useRef<HTMLVideoElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const fontsRef = useRef<CardFonts | null>(null);
  const frameRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [clipLength, setClipLength] = useState(0);
  const [clipAt, setClipAt] = useState(0);
  const [video, setVideo] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [canRecord, setCanRecord] = useState(false);

  const data = useMemo<FlightCardData>(
    () => ({ eventId, eventName, date, mark: newMark, previousBest, unit: distanceUnit, athlete: athleteName }),
    [eventId, eventName, date, newMark, previousBest, distanceUnit, athleteName],
  );

  const draw = useCallback((t: number) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && fontsRef.current) drawFlightCard(ctx, data, fontsRef.current, t, photoRef.current);
  }, [data]);

  /** Plays once. Resolves true at the end, or false if something else took over. */
  const play = useCallback((animate: boolean) => new Promise<boolean>((resolve) => {
    cancelAnimationFrame(frameRef.current);
    if (!animate) { draw(FLIGHT_SECONDS); resolve(true); return; }
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / 1000);
      draw(Math.min(t, FLIGHT_SECONDS));
      if (t < FLIGHT_SECONDS) frameRef.current = requestAnimationFrame(tick);
      else resolve(true);
    };
    frameRef.current = requestAnimationFrame(tick);
  }), [draw]);

  useEffect(() => {
    let live = true;
    setCanRecord(videoType() !== null);
    loadCardFonts().then((f) => {
      if (!live) return;
      fontsRef.current = f;
      play(!prefersReducedMotion());
    });
    return () => { live = false; cancelAnimationFrame(frameRef.current); };
  }, [play]);

  // Focus moves in, stays in, and goes back where it was.
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input[type=range]')];
      const first = items[0], last = items[items.length - 1], active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialogRef.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); from?.focus?.(); };
  }, [onClose]);

  const dropFile = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null; photoRef.current = null; clipRef.current = null;
  }, []);
  useEffect(() => () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    dropFile();
  }, [dropFile]);

  const showStill = () => { cancelAnimationFrame(frameRef.current); setVideo(null); draw(FLIGHT_SECONDS); };

  // The file is read on this device only. Nothing is uploaded.
  const pick = async (file: File | undefined) => {
    if (!file) return;
    dropFile(); setMessage(''); setClipLength(0); setHasPhoto(false);
    const url = URL.createObjectURL(file);
    urlRef.current = url;
    try {
      if (file.type.startsWith('video/')) {
        const el = document.createElement('video');
        el.muted = true; el.playsInline = true; el.preload = 'auto'; el.src = url;
        await new Promise<void>((ok, no) => { el.onloadeddata = () => ok(); el.onerror = () => no(new Error('video')); el.load(); });
        if (urlRef.current !== url) return;
        el.onseeked = () => { if (clipRef.current === el) showStill(); };
        clipRef.current = el;
        photoRef.current = { source: el, width: el.videoWidth, height: el.videoHeight };
        const length = Number.isFinite(el.duration) ? Math.min(el.duration, MAX_CLIP_SECONDS) : 0;
        setClipLength(length); setClipAt(length / 2);
        el.currentTime = length / 2;
      } else {
        const img = new Image();
        img.src = url;
        await img.decode();
        if (urlRef.current !== url) return;
        photoRef.current = { source: img, width: img.naturalWidth, height: img.naturalHeight };
      }
      setHasPhoto(true);
      showStill();
    } catch {
      if (urlRef.current !== url) return;
      dropFile(); showStill();
      setMessage("That file won't open here. Try a different photo.");
    }
  };

  const clearPhoto = () => { dropFile(); setHasPhoto(false); setClipLength(0); showStill(); };

  const say = (outcome: string) =>
    setMessage(outcome === 'downloaded' ? 'Saved to your downloads.' : outcome === 'failed' ? "That didn't work. Try again." : '');

  const sharePicture = async () => {
    haptic('select');
    cancelAnimationFrame(frameRef.current);
    draw(FLIGHT_SECONDS);
    try { say(await shareBlob(await canvasToPng(canvasRef.current!), 'New PR', 'new-pr.png')); } catch { say('failed'); }
  };

  // Recording runs in real time, so sharing it is a second tap: phones only open
  // the share sheet straight after one.
  const makeVideo = async () => {
    const type = videoType(), canvas = canvasRef.current;
    if (!type || !canvas) return;
    haptic('select');
    setBusy(true); setMessage('');
    try {
      const stream = canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
      recorderRef.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const done = new Promise<Blob>((ok, no) => {
        rec.onstop = () => ok(new Blob(chunks, { type: type.split(';')[0] }));
        rec.onerror = () => no(new Error('recorder'));
      });
      draw(0);
      rec.start();
      await play(true);
      await new Promise((r) => setTimeout(r, 300)); // hold the last frame
      if (rec.state !== 'inactive') rec.stop();
      const blob = await done;
      stream.getTracks().forEach((tr) => tr.stop());
      if (!blob.size) throw new Error('empty');
      setVideo(blob);
    } catch { say('failed'); }
    setBusy(false);
  };

  const shareVideo = async () => {
    if (!video) return;
    haptic('select');
    say(await shareBlob(video, 'New PR', `new-pr.${video.type.includes('mp4') ? 'mp4' : 'webm'}`));
  };

  const mark = formatDistance(newMark, distanceUnit);
  const summary = [
    `New PR. ${eventName}, ${mark}.`,
    previousBest !== null ? `${formatDistance(newMark - previousBest, distanceUnit)} past your old best.` : '',
    comparisonLine(newMark) ? `${comparisonLine(newMark)}.` : '',
  ].filter(Boolean).join(' ');

  // Rendered on <body> so the tab bar can't sit on top of it.
  return createPortal(
    <div className="flight" role="dialog" aria-modal="true" aria-label="New personal record" ref={dialogRef} tabIndex={-1}>
      <canvas ref={canvasRef} width={CARD_W} height={CARD_H} className="flight-canvas" role="img" aria-label={summary} />
      <div className="flight-panel">
        {clipLength > 0 && (
          <label className="flight-scrub">
            Pick the moment
            <input
              type="range" min={0} max={clipLength} step={0.03} value={clipAt} disabled={busy}
              onChange={(e) => { const at = Number(e.target.value); setClipAt(at); if (clipRef.current) clipRef.current.currentTime = at; }}
            />
          </label>
        )}
        <p className="flight-message" role="status">{busy ? 'Making your video…' : message}</p>
        <div className="flight-actions">
          <button type="button" className="flight-main" onClick={sharePicture} disabled={busy}>Share picture</button>
          {canRecord && (video
            ? <button type="button" className="flight-main" onClick={shareVideo}>Share video</button>
            : <button type="button" onClick={makeVideo} disabled={busy}>Make video</button>)}
          <button type="button" onClick={() => (hasPhoto ? clearPhoto() : fileRef.current?.click())} disabled={busy}>
            {hasPhoto ? 'Remove photo' : 'Add your photo'}
          </button>
          <button type="button" onClick={() => play(true)} disabled={busy}>Replay</button>
        </div>
        <button type="button" className="flight-done" onClick={onClose}>Done</button>
        <input
          ref={fileRef} type="file" accept="image/*,video/*" hidden
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }}
        />
      </div>
    </div>,
    document.body,
  );
}
