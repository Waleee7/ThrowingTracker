// Frame for pages a stranger can read without setting up a profile: privacy,
// terms, not-found and the error screen.
import Link from 'next/link';
import { AppLogo } from '@/components/Icons';

export default function PlainPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="plain-page">
      <Link href="/" className="plain-home">
        <AppLogo size={32} />
        ThrowingTracker
      </Link>
      {children}
      <nav className="legal-links" aria-label="About">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <a href="https://github.com/Waleee7/ThrowingTracker/issues" target="_blank" rel="noreferrer">Report a problem</a>
      </nav>
    </main>
  );
}
