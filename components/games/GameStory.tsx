import Link from 'next/link';

// The game's own story (headline is the section title above it): dek, body,
// and a way into the night it belongs to.
// The game page shows the dek; the story itself stays in the page (for
// readers who want it and for search) behind "Read the full story".
export function GameStory({ dek, body, nightHref, nightTitle }: { dek: string; body: string; nightHref: string | null; nightTitle: string | null }) {
  const paras = body.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const para = (t: string, i: number) => <p key={i} className="text-[15px] leading-[1.7]" style={{ color: 'var(--text)' }}>{t}</p>;
  return (
    <article className="flex flex-col gap-4">
      {dek && <p className="text-base font-semibold leading-relaxed lg:text-lg" style={{ color: 'var(--text-bright)' }}>{dek}</p>}
      {paras.length > 0 && (dek ? (
        <details className="group">
          <summary className="cursor-pointer list-none text-sm font-bold group-open:hidden" style={{ color: 'var(--heat)' }}>Read the full story →</summary>
          <div className="flex flex-col gap-4">{paras.map(para)}</div>
        </details>
      ) : paras.map(para))}
      {nightHref && (
        <Link href={nightHref} className="self-start text-xs font-bold uppercase hover:opacity-80" style={{ color: 'var(--heat)', fontFamily: 'var(--font-geist-mono), ui-monospace, monospace', letterSpacing: '0.04em' }}>
          The whole night{nightTitle ? `: ${nightTitle}` : ''} →
        </Link>
      )}
    </article>
  );
}
