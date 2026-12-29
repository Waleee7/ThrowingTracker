import type { Metadata } from 'next';
import PlainPage from '@/components/PlainPage';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What ThrowingTracker stores, where it stays, and what leaves your device.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <PlainPage>
      <h1>Privacy</h1>
      <p className="updated">Last updated December 29, 2026</p>

      <p>
        Short version: there are no accounts, no ads and no analytics trackers. Your training log stays
        on your device. The one exception is the Coach screen, explained below.
      </p>

      <h2>What stays on your device</h2>
      <p>
        Your profile, sessions, marks, notes, goals, meets and settings are saved in your browser&apos;s
        storage. Photos, videos and voice-overs you attach are saved there too. We do not receive copies
        and cannot recover them for you.
      </p>
      <p>
        If you clear your browser data, delete the app or lose your phone, the log is gone. Use
        Profile, then Export backup, to keep a copy. The backup file does not include videos or large
        photos. Profile, then Delete all data, removes everything from the device.
      </p>

      <h2>What leaves your device: the Coach screen</h2>
      <p>When you send the coach a message, your browser sends our server:</p>
      <ul>
        <li>the messages in that chat, and</li>
        <li>
          a summary of your log: name, sex, school or career stage, level, events, goals, training
          streak and totals, readiness score, personal bests, and your 10 most recent sessions with
          up to 90 characters of each session&apos;s notes.
        </li>
      </ul>
      <p>
        When the live AI coach is switched on, our server passes that to Anthropic, the company that
        makes the Claude model, to write the reply. Anthropic handles it under its own terms
        (<a href="https://www.anthropic.com/legal/privacy">anthropic.com/legal/privacy</a>). When it
        is switched off, the screen says &ldquo;Quick tips mode&rdquo; and replies are built on our
        server without sending anything to Anthropic.
      </p>
      <p>
        We do not keep a database of chats. Session notes can mention injuries or health, so leave out
        anything you would not want sent. If you never message the coach, none of this is sent.
      </p>

      <h2>Server and browser details</h2>
      <ul>
        <li>
          The site is hosted on Vercel, which like any web host records technical details of requests,
          such as your IP address. Our server also holds IP addresses briefly in memory to stop the
          coach being abused.
        </li>
        <li>
          Voice logging uses your browser&apos;s own speech recognition. Some browsers send that audio
          to the browser maker to turn it into text. It is optional.
        </li>
        <li>Share cards and exports leave your device only when you choose to share or send them.</li>
      </ul>

      <h2>Young athletes</h2>
      <p>If you are under 18, ask a parent, guardian or coach before using the Coach screen.</p>

      <h2>Questions</h2>
      <p>
        Open an issue at{' '}
        <a href="https://github.com/Waleee7/ThrowingTracker/issues">github.com/Waleee7/ThrowingTracker/issues</a>.
        Issues are public, so do not include personal information.
      </p>
    </PlainPage>
  );
}
