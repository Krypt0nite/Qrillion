import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-5 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display mt-4 text-3xl text-ink">Nothing at this depth</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-3">
        The page you were looking for is not here. It may never have been.
      </p>
      <Link
        href="/"
        className="mt-8 rounded-xl border border-white/12 bg-white/[0.04] px-5 py-2.5 text-sm text-ink transition-colors hover:bg-white/[0.08]"
      >
        Back to the surface
      </Link>
    </div>
  );
}
