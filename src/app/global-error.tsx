'use client';

// Catches crashes in the root layout itself (header, providers), which
// error.tsx cannot. It replaces the whole document, so it brings its own.
import './globals.css';
import ErrorScreen from '@/components/ErrorScreen';

export default function GlobalError(props: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <ErrorScreen {...props} />
      </body>
    </html>
  );
}
