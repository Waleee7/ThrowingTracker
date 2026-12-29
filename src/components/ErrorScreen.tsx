'use client';

// Shown when a screen crashes. The athlete's data is still in storage, so the
// two things that matter are "try again" and "get a copy out".
import { useEffect } from 'react';
import { exportToJSON } from '@/lib/export';
import PlainPage from '@/components/PlainPage';

export default function ErrorScreen({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);

  return (
    <PlainPage>
      <h1>That one slipped.</h1>
      <p>Something went wrong on this screen. Your training log is still saved on this device.</p>
      <div className="plain-actions">
        <button type="button" className="primary-button" onClick={reset}>Try again</button>
        <button type="button" className="secondary-button" onClick={exportToJSON}>Export backup</button>
      </div>
    </PlainPage>
  );
}
