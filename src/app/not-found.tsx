import type { Metadata } from 'next';
import Link from 'next/link';
import PlainPage from '@/components/PlainPage';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <PlainPage>
      <h1>Foul. Out of sector.</h1>
      <p>That page doesn&apos;t exist. Your training log is right where you left it.</p>
      <div className="plain-actions">
        <Link href="/" className="primary-button">Back to the circle</Link>
      </div>
    </PlainPage>
  );
}
