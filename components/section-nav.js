"use client";

import { cx } from "@/components/ui";

/** The tabs of a client's page: each one is its own view, so nobody scrolls down to find things. */
export const TABS = [
  { id: "overview", label: "Overview" },
  { id: "week", label: "Week" },
  { id: "diet-plan", label: "Diet plan" },
  { id: "exercise", label: "Exercise" },
  { id: "progress", label: "Progress" },
  { id: "health", label: "Health" },
  { id: "reports", label: "Reports" },
];

export default function SectionNav({ value, onChange, skip = [] }) {
  const tabs = TABS.filter((t) => !skip.includes(t.id));
  return (
    <nav aria-label="Client sections" className="sticky top-[var(--bar)] z-20 -mx-4 border-b border-line bg-ink/90 px-4 backdrop-blur sm:-mx-8 sm:px-8 lg:mx-0 lg:rounded-full lg:border lg:px-2">
      <ul role="tablist" className="no-scrollbar flex gap-1.5 overflow-x-auto py-2">
        {tabs.map((t) => (
          <li key={t.id} className="shrink-0">
            <button
              type="button"
              role="tab"
              aria-selected={value === t.id}
              onClick={() => onChange(t.id)}
              className={cx(
                "block rounded-full px-4 py-1.5 text-sm font-semibold transition-all duration-200",
                value === t.id ? "bg-gradient-to-b from-[#58e682] to-[#2fcf5a] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]" : "text-muted hover:bg-white/8 hover:text-white"
              )}
            >
              {t.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
