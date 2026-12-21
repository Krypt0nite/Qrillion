'use client';

import * as React from 'react';

/**
 * The last line of defence. Deliberately shows no technical detail: a stack
 * or an internal message on a player's screen helps nobody and tells an
 * attacker something.
 */
export default function ErrorBoundary({
  error, reset,
}: {
  error: Error & { digest?: string }; reset: () => void;
}) {
  React.useEffect(() => {
    console.error('[qrillion]', error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-5 text-center">
      <p className="eyebrow">Something broke</p>
      <h1 className="display mt-4 text-3xl text-ink">That did not go as planned</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-3">
        The page could not be rendered. Your run is stored on the server, so
        nothing has been lost.
      </p>
      <button
        onClick={reset}
        className="mt-8 rounded-xl border border-violet/60 bg-violet/90 px-5 py-2.5 text-sm text-white transition-colors hover:bg-violet"
      >
        Try again
      </button>
    </div>
  );
}
