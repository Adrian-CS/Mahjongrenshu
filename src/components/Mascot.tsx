import type { ReactNode } from "react";

/** Pin-chan: a tile with a face that comments on your play. */
export function Mascot({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-end gap-2">
      <svg className="mascot" viewBox="0 0 60 72" aria-hidden="true">
        <rect x="6" y="10" width="48" height="58" rx="12" fill="#e8a33a" />
        <rect x="6" y="4" width="48" height="58" rx="12" fill="#fffaf2" stroke="#ded2bb" strokeWidth="2" />
        <circle cx="30" cy="22" r="6" fill="none" stroke="#c23b2c" strokeWidth="3" />
        <circle cx="21" cy="36" r="3" fill="#3b2f2a" />
        <circle cx="39" cy="36" r="3" fill="#3b2f2a" />
        <circle cx="15" cy="43" r="4" fill="#f2a08f" opacity="0.8" />
        <circle cx="45" cy="43" r="4" fill="#f2a08f" opacity="0.8" />
        <path d="M25 43 q5 5 10 0" stroke="#3b2f2a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </svg>
      <p className="bubble">{children}</p>
    </div>
  );
}

/** Round hanko-style stamp: 正 for right, 誤 for wrong, 和 for a win… */
export function Stamp({ children, tone }: { children: ReactNode; tone: "ok" | "ng" | "warn" }) {
  const colors = { ok: "text-ok bg-ok-bg", ng: "text-ng bg-ng-bg", warn: "text-warn bg-warn-bg" }[tone];
  return (
    <span className={`stamp ${colors}`} aria-hidden="true">
      {children}
    </span>
  );
}
