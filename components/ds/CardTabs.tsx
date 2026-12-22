'use client';
// Several short lists in one card, one shown at a time (compact homepage,
// 2026-12-21: the page was 14 phone screens). Every panel is server-rendered
// into the HTML, so search engines and assistants still read all of them;
// this only switches which one shows.
import { useState, type ReactNode } from 'react';

export type CardTab = { key: string; label: string; panel: ReactNode };

export function CardTabs({ tabs, label }: { tabs: CardTab[]; label: string }) {
  const [on, setOn] = useState(tabs[0]?.key);
  if (!tabs.length) return null;
  return (
    <div className="overflow-hidden rounded-2xl border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
      <div role="tablist" aria-label={label} className="flex border-b" style={{ borderColor: 'var(--border-soft)' }}>
        {tabs.map(t => {
          const active = t.key === on;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={active} id={`tab-${t.key}`} aria-controls={`panel-${t.key}`}
              onClick={() => setOn(t.key)}
              className="min-h-[44px] flex-1 border-b-2 px-2 text-[13px] font-bold transition-colors"
              style={{ borderColor: active ? 'var(--heat)' : 'transparent', color: active ? 'var(--text-bright)' : 'var(--text-muted)' }}>
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map(t => (
        <div key={t.key} role="tabpanel" id={`panel-${t.key}`} aria-labelledby={`tab-${t.key}`} hidden={t.key !== on}>
          {t.panel}
        </div>
      ))}
    </div>
  );
}
