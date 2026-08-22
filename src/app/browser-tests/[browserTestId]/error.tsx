"use client";

export default function BrowserTestError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="app-shell"><section className="error-state"><p className="kicker">Browser test unavailable</p><h1>We couldn’t load this browser test.</h1><p>It may have been removed, or the connection may be temporary.</p><button className="primary-button" onClick={reset}>Try again</button></section></main>;
}
