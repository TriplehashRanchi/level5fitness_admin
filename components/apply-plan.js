"use client";

import { useState } from "react";
import Link from "next/link";
import { api, messageOf } from "@/lib/api";
import { addDays, todayKey } from "@/lib/dates";
import { useApi } from "@/lib/use-api";
import { PLANS_CHANGED } from "@/components/group-plan";
import { Alert, Button, cx, Field, Input, Modal, segClass } from "@/components/ui";

const SPANS = [1, 3, 7, 14, 30];
const contents = (p) => [p.meals?.length ? `${p.meals.length} meal${p.meals.length === 1 ? "" : "s"}` : null, p.workout ? `Workout: ${p.workout.title}` : null].filter(Boolean).join(" · ");

/**
 * "Add a saved plan" on a client's page: pick one of the dietitian's own plans, a start day and how many days,
 * and it is added to this client. Plans are written once on the Plans page.
 */
export default function ApplyPlan({ clientId, onApplied }) {
  const [open, setOpen] = useState(false);
  const { data } = useApi(open ? "/dietitian/plan-templates" : null);
  const [picked, setPicked] = useState(null);
  const [start, setStart] = useState(todayKey);
  const [span, setSpan] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);

  const close = () => { if (!busy) { setOpen(false); setError(null); } };
  const add = async () => {
    const plan = data?.plans.find((p) => p.id === picked);
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      const days = Array.from({ length: span }, (_, i) => addDays(start, i));
      const res = await api("/dietitian/plans/bulk", {
        method: "POST",
        body: {
          clientIds: [clientId],
          days,
          meals: (plan.meals ?? []).map((m) => ({ mealSlot: m.mealSlot, title: m.title, details: m.details ?? undefined, calories: m.calories ?? undefined })),
          workout: plan.workout ?? undefined,
        },
      });
      const line = res.results?.[0];
      if (!line?.ok) throw new Error(line?.error ?? "Nothing was added. Those days may already be full.");
      setOpen(false);
      setPicked(null);
      setNote(line.skipped?.length ? `Added. ${line.skipped.length} day${line.skipped.length === 1 ? "" : "s"} were already full, so the meals were not added there.` : "Plan added.");
      window.dispatchEvent(new Event(PLANS_CHANGED));
      onApplied?.();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="sm" onClick={() => { setNote(null); setOpen(true); }}><span aria-hidden="true" className="text-base leading-none">+</span> Add a saved plan</Button>
      {note ? <p className="basis-full text-xs text-muted" role="status">{note}</p> : null}
      <Modal
        open={open}
        onClose={close}
        wide
        title="Add a saved plan"
        footer={<><Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button><Button onClick={add} loading={busy} disabled={!picked}>Add to client</Button></>}
      >
        {!data ? <p className="text-sm text-muted">Loading your plans…</p> : data.plans.length === 0 ? (
          <p className="rounded-xl bg-white/[0.04] px-4 py-3 text-sm text-muted">You have no saved plans yet. <Link href="/plans" className="font-semibold text-brand hover:underline">Write one on the Plans page</Link>, then add it here.</p>
        ) : (
          <div className="space-y-5">
            <ul className="max-h-64 space-y-2 overflow-y-auto" role="radiogroup" aria-label="Saved plans">
              {data.plans.map((p) => (
                <li key={p.id}>
                  <label className={cx("flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 transition-colors", picked === p.id ? "border-brand/50 bg-brand/10" : "border-white/10 bg-card-2 hover:border-white/25")}>
                    <input type="radio" name="plan" checked={picked === p.id} onChange={() => setPicked(p.id)} className="h-4 w-4 shrink-0 accent-brand" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-white">{p.name}</span><span className="block truncate text-xs text-muted">{contents(p)}</span></span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <Field label="Starting on"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-zinc-200">For how many days</span>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="For how many days">
                  {SPANS.map((n) => <button key={n} type="button" aria-pressed={span === n} onClick={() => setSpan(n)} className={cx(segClass(span === n), "border border-white/10", span !== n && "bg-card-2")}>{n === 1 ? "1 day" : `${n} days`}</button>)}
                </div>
              </div>
            </div>
            {picked && data.plans.find((p) => p.id === picked)?.workout ? <p className="rounded-xl bg-warn/10 px-4 py-2.5 text-xs text-warn">A workout already planned on these days will be replaced.</p> : null}
            {error ? <Alert>{error}</Alert> : null}
          </div>
        )}
      </Modal>
    </>
  );
}
