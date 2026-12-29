// Launch screen: the AppLogo mark with its own story played out — the implement
// takes one turn in the ring, releases along the arc, and lands. Pure markup +
// CSS (globals.css `.launch`), so it paints with the server HTML and needs no JS.
// Geometry mirrors AppLogo in Icons.tsx; the resting state IS that logo.
export default function LaunchSplash() {
  return (
    <div className="launch" aria-hidden="true">
      <svg className="launch-mark" width="160" height="160" viewBox="0 0 48 48" fill="none">
        <defs>
          <linearGradient id="launchGrad" x1="0" y1="0" x2="48" y2="48">
            <stop offset="0%" stopColor="#FF5A1F" />
            <stop offset="100%" stopColor="#CF4015" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r="22" fill="url(#launchGrad)" />
        <circle cx="24" cy="32" r="5" stroke="white" strokeWidth="1.5" opacity="0.8" />
        <g stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.6">
          <path className="launch-sector" d="M24 32L16 10" pathLength="1" />
          <path className="launch-sector" d="M24 32L32 10" pathLength="1" />
        </g>
        <path className="launch-trail" d="M24 30Q20 16 28 12" pathLength="1" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
        <circle className="launch-ripple" cx="28" cy="12" r="3.5" stroke="white" strokeWidth="1" />
        <circle className="launch-ball" cx="28" cy="12" r="3.5" fill="white" />
      </svg>
      <div className="launch-word">
        Throwing<span>Tracker</span>
      </div>
    </div>
  );
}
