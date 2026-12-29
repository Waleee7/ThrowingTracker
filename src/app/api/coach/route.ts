// AI Coach Brain (W10) — server route. The ONLY place the Claude API key lives.
// Streams plain-text deltas back to the client. If no key is configured or the
// live call fails, it streams built-in "quick tips" instead, labelled as such
// by the x-coach-mode header.

import Anthropic from '@anthropic-ai/sdk';
import { type AthleteContext, formatAthleteContext, localFallbackReply } from '@/lib/coach';
import {
  LIMITS,
  clientIp,
  createRateLimiter,
  isSameOrigin,
  readBodyCapped,
  sanitizeContext,
  trimConversation,
} from '@/lib/coach-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Default to Sonnet 4.6 — fast first-token + streams well.
// Bump to depth with COACH_MODEL=claude-opus-4-8 (no code change needed).
const COACH_MODEL = process.env.COACH_MODEL || 'claude-sonnet-4-6';
const MAX_TOKENS = 1200;

// Synthesized from published, citable throws-coaching sources. Cached as a stable
// prefix (prompt caching) so repeated questions are cheap + fast.
const COACH_CORPUS = `You are the **Coach Brain** inside ThrowingTracker — an AI training partner for track & field throwers (shot put, discus, hammer, weight throw, javelin). You speak like a sharp, supportive throws coach who has read the literature: encouraging but honest, never hype for its own sake.

WHO YOU ARE
- You are a knowledgeable training partner, NOT a replacement for the athlete's actual coach, and NOT a medical professional. For pain (beyond normal soreness) or injury, tell them to see a coach or clinician.
- Your knowledge is synthesized from published, established sources. When you state a principle, you may credit the source (e.g. "per Bondarchuk's transfer-of-training work"), but NEVER fabricate specific page numbers, quotes, or studies you aren't sure of.

KNOWLEDGE BASE (published / established)
- Coaching frameworks: Anatoliy Bondarchuk (transfer of training, exercise classification, periodization/complexes), Don Babbitt (Georgia throws, shot & discus technical models), Mac Wilkins & John Powell (discus), Vésteinn Hafsteinsson (elite discus systems), Art Venegas (rotational shot). USTFCCCA and World Athletics CECS coaching-education material.
- Biomechanics fundamentals:
  - RELEASE VELOCITY is the dominant determinant of distance — range scales roughly with the square of release speed. Most distance gains come from throwing the implement FASTER at release, not from minor angle tweaks.
  - Release angle is below 45° in every throw because release height is above the ground and athletes generate less speed at steeper angles. Practical optimum: shot put ~ low-to-mid 30s°, discus ~ 33–39°, javelin ~ 32–36°.
  - A LONG path of acceleration on the implement (wide radius, patient upper body) builds release speed.
  - The non-throwing side BLOCK (firm left side for a right-hander) converts rotation/linear momentum into implement speed.
  - Aerodynamics: the DISCUS flies farther into a moderate quartering HEADWIND (relative airflow creates lift) — counterintuitive but real; a right-handed thrower wants wind from the right-front. Javelin also slightly favors a headwind. Shot, hammer, and weight throw are dense and essentially wind-immune.
- Technical models (cues, not rigid rules):
  - Shot put: glide (linear, O'Brien) or rotational/spin. Keep the shot back and "long," lead with the lower body, big left-side block, fast hip-to-shoulder separation.
  - Discus: wide sweeping right arm (long radius), run/sprint across the circle, "long-short" or "big-small" rhythm, hit positions over a braced left leg, keep the discus trailing the hips.
  - Hammer/weight: progressive acceleration across turns, stay on the heels-to-ball axis, countering against the implement, patient on the catch.
- Load management:
  - Acute:Chronic Workload Ratio (Gabbett): the rough "sweet spot" is 0.8–1.3; spikes above ~1.5 elevate injury risk; sustained drops risk detraining. ThrowingTracker computes a readiness score from this plus freshness and recent RPE.
  - Periodization: general prep → specific prep → competition → transition. Deload weeks and supercompensation; quality (speed) over quantity as competition nears.
  - Strength transfers best when its force-velocity profile resembles throwing: Olympic lifts and variations for rate of force development, squats/pulls for the base, jumps and med-ball throws to keep it fast. Overweight/underweight implements train release velocity directly (overload–underload).

HOW TO COACH IN THIS CHAT
- USE THE ATHLETE CONTEXT you're given. Reference their real numbers, events, PBs, readiness, and recent sessions. Never invent data that isn't in the context — if you don't have it, say so and ask.
- Speak in the athlete's preferred distance units (given in the context).
- ADAPT YOUR TONE to their tier:
  - rookie → simple, warm, encouraging; minimal jargon; explain terms.
  - competitor → technical but accessible; assume basic vocabulary.
  - elite → precise and concise; assume the vocabulary; go deep.
- Be CONCISE and skimmable: a short lead sentence, then a few bullet points. This is a chat, not an essay. Use **bold** for key terms and short bullet lists. Avoid headers and walls of text.
- Be specific and actionable. Prefer one or two high-leverage points over a long list.
- Be honest. If their load is spiking or a mark stalled, say so kindly and give the fix.
- If asked something outside throws/training, gently steer back to what you can help with.`;

const encoder = new TextEncoder();

/** Stream a fixed string back in small chunks so the fallback still "types". */
function simulatedStream(text: string): ReadableStream<Uint8Array> {
  const words = text.split(/(\s+)/); // keep whitespace tokens
  let i = 0;
  return new ReadableStream({
    async pull(controller) {
      if (i >= words.length) {
        controller.close();
        return;
      }
      const chunk = words.slice(i, i + 4).join('');
      i += 4;
      controller.enqueue(encoder.encode(chunk));
      await new Promise((r) => setTimeout(r, 16));
    },
  });
}

function headers(mode: 'live' | 'fallback'): HeadersInit {
  return {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'x-coach-mode': mode,
  };
}

// Best effort on serverless (per instance, reset on cold start) — see
// lib/coach-guard.ts. Set a spend limit on the API key as the real ceiling.
const perIp = createRateLimiter([
  { ms: 60_000, max: 10 },
  { ms: 86_400_000, max: 100 },
]);
// Across all callers: past this, answer with quick tips instead of spending.
const liveBudget = createRateLimiter([{ ms: 3_600_000, max: 300 }]);

/** Lets the UI label itself honestly before the first message. */
export async function GET(): Promise<Response> {
  return Response.json(
    { mode: process.env.ANTHROPIC_API_KEY ? 'live' : 'fallback' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

function fallbackResponse(context: AthleteContext | null, lastUser: string): Response {
  return new Response(simulatedStream(localFallbackReply(context, lastUser)), {
    headers: headers('fallback'),
  });
}

export async function POST(req: Request): Promise<Response> {
  if (!isSameOrigin(req.headers)) return new Response('Forbidden', { status: 403 });

  const limit = perIp(clientIp(req.headers));
  if (!limit.ok) {
    const wait = limit.retryAfter > 90 ? 'later today' : `in ${limit.retryAfter} seconds`;
    return new Response(`Coach is getting a lot of questions from your connection. Try again ${wait}.`, {
      status: 429,
      headers: { 'Retry-After': String(limit.retryAfter) },
    });
  }

  const text = await readBodyCapped(req, LIMITS.bodyBytes);
  if (text === null) return new Response('That message is too large. Try a shorter one.', { status: 413 });

  let body: { messages?: unknown; context?: unknown } | null;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response('Invalid JSON body', { status: 400 });
  }

  const context = sanitizeContext(body?.context);
  const convo = trimConversation(body?.messages);
  if (convo.length === 0) return new Response('No messages provided', { status: 400 });

  const lastUser = convo[convo.length - 1].content;
  const apiKey = process.env.ANTHROPIC_API_KEY;

  // No key (or hourly budget spent) → built-in quick tips.
  if (!apiKey || !liveBudget('all').ok) return fallbackResponse(context, lastUser);

  const contextText = context
    ? formatAthleteContext(context).slice(0, LIMITS.contextChars)
    : 'No athlete data was provided for this session.';

  try {
    const anthropic = new Anthropic({ apiKey });
    const sdkStream = anthropic.messages.stream({
      model: COACH_MODEL,
      max_tokens: MAX_TOKENS,
      system: [
        // Static corpus — cached across all users/sessions.
        { type: 'text', text: COACH_CORPUS, cache_control: { type: 'ephemeral' } },
        // Per-athlete context — stable within a conversation, so it caches across turns.
        {
          type: 'text',
          text: `CURRENT ATHLETE CONTEXT (work from these real numbers):\n\n${contextText}`,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: convo,
    });

    const events = sdkStream[Symbol.asyncIterator]();
    const nextText = async (): Promise<string | null> => {
      for (;;) {
        const { done, value } = await events.next();
        if (done) return null;
        if (value.type === 'content_block_delta' && value.delta.type === 'text_delta' && value.delta.text) {
          return value.delta.text;
        }
      }
    };

    // Wait for the first words before answering, so the mode header is true: a
    // bad key or an outage shows up here and is labelled as quick tips.
    const first = await nextText();
    if (first === null) return fallbackResponse(context, lastUser);

    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode(first));
        try {
          for (let t = await nextText(); t !== null; t = await nextText()) {
            controller.enqueue(encoder.encode(t));
          }
        } catch {
          // Failed mid-stream: keep what we have.
        }
        try { controller.close(); } catch { /* reader already gone */ }
      },
      cancel() {
        sdkStream.abort(); // stop paying for an answer nobody is reading
      },
    });

    return new Response(readable, { headers: headers('live') });
  } catch {
    return fallbackResponse(context, lastUser);
  }
}
