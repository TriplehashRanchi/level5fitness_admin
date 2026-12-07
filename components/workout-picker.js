"use client";

import { useMemo, useState } from "react";
import { useApi } from "@/lib/use-api";
import { Input } from "@/components/ui";

const fold = (t) => String(t ?? "").toLowerCase();

/** What a saved workout fills into a plan: title, minutes, calories and a first line of instructions the dietitian can edit. */
export function workoutItem(w) {
  const lines = [w.focus ? `Focus: ${w.focus}` : null, w.exerciseCount ? `${w.exerciseCount} exercises` : null].filter(Boolean);
  return { title: w.title, durationMin: String(w.durationMin), kcal: String(w.kcal), instructions: lines.length ? lines.join("\n") : `${w.title}: ${w.durationMin} minutes` };
}

/**
 * The gym's saved workouts, ready to pick: one tap fills the plan. If there is nothing saved yet, it says so
 * and the plan is simply written fresh below it.
 */
export default function WorkoutPicker({ onPick, chosen }) {
  const { data } = useApi("/workouts");
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const needle = fold(q.trim());
    const all = data?.workouts ?? [];
    return (needle ? all.filter((w) => [w.title, w.focus, w.category].some((t) => fold(t).includes(needle))) : all).slice(0, 8);
  }, [q, data]);

  if (!data) return <p className="text-xs text-muted">Loading saved workouts…</p>;
  if (data.workouts.length === 0) return <p className="rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-xs text-muted">No saved workouts yet. Write a new one below.</p>;
  return (
    <div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search saved workouts" aria-label="Search saved workouts" />
      {list.length ? (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {list.map((w) => (
            <li key={w.id}>
              <button
                type="button"
                onClick={() => onPick(workoutItem(w))}
                className={`w-full rounded-2xl border px-4 py-3 text-left transition-colors ${chosen === w.title ? "border-brand/50 bg-brand/10" : "border-white/10 bg-card-2 hover:border-white/25"}`}
              >
                <span className="block truncate text-sm font-semibold text-white">{w.title}</span>
                <span className="mt-0.5 block truncate text-xs text-muted">{w.durationMin} min · {w.kcal} kcal{w.focus ? ` · ${w.focus}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-xs text-muted">Nothing matches. Write a new one below.</p>}
    </div>
  );
}
