import type { Metadata } from 'next';
import PlainPage from '@/components/PlainPage';

export const metadata: Metadata = {
  title: 'Terms',
  description: 'The plain-language terms for using ThrowingTracker.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <PlainPage>
      <h1>Terms</h1>
      <p className="updated">Last updated December 29, 2026</p>

      <p>ThrowingTracker is a free training log for throwers. By using it you agree to the following.</p>

      <h2>Not medical advice, not your coach</h2>
      <p>
        Readiness scores, technique cues, implement suggestions and coach replies are general training
        information. They are not medical advice and not a replacement for your coach. They can be
        wrong, including replies written by AI. See a clinician for pain or injury, and check
        competition rules and implement weights with your governing body.
      </p>

      <h2>Throw safely</h2>
      <p>
        Throwing implements can seriously hurt people. Train at a proper facility, follow its rules,
        and make sure the sector is clear before every throw.
      </p>

      <h2>Your data is your responsibility</h2>
      <p>
        Your log lives on your device. We cannot restore it if it is lost. Export backups if it
        matters to you.
      </p>

      <h2>Fair use</h2>
      <p>
        Do not try to break, overload or abuse the service, including the coach. We may limit or block
        requests, and features may change or stop.
      </p>

      <h2>No warranty</h2>
      <p>
        The app is provided as is, without any warranty. To the extent the law allows, the people who
        build it are not liable for loss or injury that comes from using it.
      </p>

      <h2>Contact</h2>
      <p>
        Open an issue at{' '}
        <a href="https://github.com/Waleee7/ThrowingTracker/issues">github.com/Waleee7/ThrowingTracker/issues</a>.
      </p>
    </PlainPage>
  );
}
