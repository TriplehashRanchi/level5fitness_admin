"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, messageOf } from "@/lib/api";
import { SLOT_LABEL, SLOTS } from "@/lib/body";
import { useApi } from "@/lib/use-api";
import { useAuth } from "@/lib/auth";
import WorkoutPicker from "@/components/workout-picker";
import { foodItem } from "@/components/food-helper";
import { ListTable } from "@/components/table";
import { Alert, Button, ConfirmDialog, cx, EmptyState, Field, Input, PageHeader, PageSpinner, Switch, Textarea } from "@/components/ui";

/** Meals a dietitian writes again and again: used only when the food library is empty. */
const IDEAS = [
  { slot: "breakfast", title: "Oats with fruit and nuts", calories: 320 },
  { slot: "breakfast", title: "Moong dal chilla with curd", calories: 280 },
  { slot: "lunch", title: "Dal, 2 roti and sabzi", calories: 550 },
  { slot: "lunch", title: "Chicken or paneer with rice and salad", calories: 620 },
  { slot: "snack", title: "Sprouts chaat", calories: 180 },
  { slot: "dinner", title: "Vegetable khichdi with curd", calories: 420 },
  { slot: "dinner", title: "Grilled paneer and sautéed vegetables", calories: 450 },
];

const freshRows = () => ["breakfast", "lunch", "snack", "dinner"].map((slot, i) => ({ key: i + 1, slot, title: "", details: "", calories: "", noteOpen: false }));
const freshWork = () => ({ title: "", durationMin: "45", kcal: "300", instructions: "" });

/** A titled block of the form with an optional switch to leave it out. */
function Block({ title, note, on, onToggle, children }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <div className={cx("flex items-start justify-between gap-4", on !== false && "mb-4")}>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-white">{title}</h2>
          {note ? <p className="mt-0.5 text-xs leading-5 text-muted">{note}</p> : null}
        </div>
        {onToggle ? <Switch checked={on} onChange={onToggle} label={`Include ${title}`} /> : null}
      </div>
      {on === false ? null : children}
    </section>
  );
}

/** One line about what is inside a saved plan. */
const contents = (p) => [p.meals?.length ? `${p.meals.length} meal${p.meals.length === 1 ? "" : "s"}` : null, p.workout ? `Workout: ${p.workout.title}` : null].filter(Boolean).join(" · ");

/** Writing a new plan: a name, the meals, and maybe a workout. Saving puts it in the list; clients are added from their own pages. */
function NewPlan({ onCancel, onSaved }) {
  const nextRow = useRef(5);
  const [name, setName] = useState("");
  const [mealsOn, setMealsOn] = useState(true);
  const [rows, setRows] = useState(freshRows);
  const [workOn, setWorkOn] = useState(false);
  const [work, setWork] = useState(freshWork);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const setRow = (key, patch) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  // A new row goes right after the last one of the same meal, so the day reads in order.
  const insertRow = (list, row) => {
    let at = -1;
    list.forEach((r, i) => { if (r.slot === row.slot) at = i; });
    if (at < 0) { at = list.length - 1; list.forEach((r, i) => { if (SLOTS.indexOf(r.slot) < SLOTS.indexOf(row.slot)) at = i; }); }
    return [...list.slice(0, at + 1), row, ...list.slice(at + 1)];
  };
  const addRow = (patch = {}) => setRows((list) => insertRow(list, { key: nextRow.current++, slot: "snack", title: "", details: "", calories: "", noteOpen: false, ...patch }));

  // The food library comes first; the built-in ideas are only a fallback when it is empty.
  const foodLibrary = useApi("/foods");
  const [foodQ, setFoodQ] = useState("");
  const libraryIdeas = useMemo(() => {
    const needle = foodQ.trim().toLowerCase();
    const all = foodLibrary.data?.foods ?? [];
    return (needle ? all.filter((f) => Object.values(f.names).flat().some((n) => String(n).toLowerCase().includes(needle))) : all).slice(0, 14).map(foodItem);
  }, [foodLibrary.data, foodQ]);
  const hasLibrary = !!foodLibrary.data && foodLibrary.data.foods.length > 0;
  const ideas = hasLibrary ? libraryIdeas : IDEAS;
  const fillWith = (idea) => setRows((list) => {
    const empty = (r) => !r.title.trim();
    const at = idea.slot ? list.findIndex((r) => empty(r) && r.slot === idea.slot) : -1;
    const any = at >= 0 ? at : list.findIndex(empty);
    if (any >= 0) return list.map((r, i) => (i === any ? { ...r, slot: idea.slot ?? r.slot, title: idea.title, details: idea.details ?? r.details, calories: String(idea.calories) } : r));
    return insertRow(list, { key: nextRow.current++, slot: idea.slot ?? "snack", title: idea.title, details: idea.details ?? "", calories: String(idea.calories), noteOpen: false });
  });

  const meals = mealsOn ? rows.filter((r) => r.title.trim()) : [];
  const problem = (() => {
    if (!name.trim()) return "Give the plan a name.";
    if (!meals.length && !workOn) return mealsOn || workOn ? "Write at least one meal, or fill in the workout." : "Turn on Meals or Workout.";
    for (const m of meals) if (m.calories !== "" && (!Number.isInteger(Number(m.calories)) || Number(m.calories) > 3000)) return `“${m.title.trim()}”: calories must be a whole number up to 3000.`;
    if (meals.length > 12) return "Up to 12 meals in a plan.";
    if (workOn) {
      if (!work.title.trim()) return "Give the workout a title.";
      if (!work.instructions.trim()) return "Add the exercises, sets and reps.";
      const d = Number(work.durationMin);
      if (!Number.isInteger(d) || d < 1 || d > 600) return "Workout minutes must be 1 to 600.";
      const k = Number(work.kcal);
      if (!Number.isInteger(k) || k < 0 || k > 5000) return "Workout calories must be a whole number up to 5000.";
    }
    return null;
  })();

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/dietitian/plan-templates", {
        method: "POST",
        body: {
          name: name.trim(),
          meals: meals.map((m) => ({ mealSlot: m.slot, title: m.title.trim(), details: m.details.trim() || undefined, calories: m.calories === "" ? undefined : Number(m.calories) })),
          workout: workOn ? { title: work.title.trim(), instructions: work.instructions.trim(), durationMin: Number(work.durationMin), kcal: Number(work.kcal) } : undefined,
        },
      });
      onSaved();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="New plan" actions={<Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>} />
      <div className="max-w-3xl space-y-4 pb-28">
        <section className="rounded-2xl border border-line bg-card p-5">
          <Field label="Plan name"><Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weight loss, 1500 kcal" autoFocus /></Field>
        </section>

        <Block title="Meals" on={mealsOn} onToggle={setMealsOn}>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.key} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2">
                  <span className="w-20 shrink-0 text-sm font-semibold text-zinc-300">{SLOT_LABEL[r.slot]}</span>
                  <Input aria-label={`${SLOT_LABEL[r.slot]}: what to eat`} value={r.title} maxLength={100} onChange={(e) => setRow(r.key, { title: e.target.value })} placeholder="What to eat" />
                  <Input aria-label="Calories" className="!w-24 shrink-0" inputMode="numeric" value={r.calories} onChange={(e) => setRow(r.key, { calories: e.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="kcal" />
                  <button type="button" onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))} aria-label="Remove this meal" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-accent/10 hover:text-accent">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
                {r.noteOpen || r.details ? (
                  <Input aria-label="Details" className="mt-2 ml-[5.5rem] !w-[calc(100%-5.5rem)] !py-2 !text-xs" value={r.details} maxLength={300} onChange={(e) => setRow(r.key, { details: e.target.value })} placeholder="Quantity, how to make it" />
                ) : (
                  <button type="button" onClick={() => setRow(r.key, { noteOpen: true })} className="mt-1 ml-[5.5rem] text-xs font-semibold text-muted transition-colors hover:text-brand">+ Add a note</button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">Add another:</span>
            {SLOTS.map((slot) => (
              <button key={slot} type="button" onClick={() => addRow({ slot })} disabled={rows.length >= 12} className="rounded-full border border-white/10 bg-card-2 px-3 py-1 text-xs font-semibold text-zinc-200 transition-colors hover:border-brand/40 hover:text-brand disabled:opacity-40">+ {SLOT_LABEL[slot]}</button>
            ))}
          </div>
          <p className="mb-2 mt-5 text-xs font-semibold text-zinc-300">From the food library</p>
          {hasLibrary ? <Input value={foodQ} onChange={(e) => setFoodQ(e.target.value)} placeholder="Search foods" aria-label="Search the food library" className="mb-2" /> : null}
          <ul className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1" aria-label="Foods">
            {ideas.map((i) => (
              <li key={i.title} className="shrink-0">
                <button type="button" onClick={() => fillWith(i)} className="rounded-full border border-line bg-card-2 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-brand/40 hover:text-brand">{i.title} · {i.calories}</button>
              </li>
            ))}
          </ul>
        </Block>

        <Block title="Workout" on={workOn} onToggle={setWorkOn}>
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-semibold text-zinc-200">Pick a saved workout</p>
              <WorkoutPicker chosen={work.title} onPick={(w) => setWork((cur) => ({ ...cur, ...w }))} />
            </div>
            <p className="border-t border-line pt-4 text-sm font-semibold text-zinc-200">Or write a new one</p>
            <Field label="Title"><Input value={work.title} maxLength={80} onChange={(e) => setWork((w) => ({ ...w, title: e.target.value }))} placeholder="e.g. Upper body" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Minutes"><Input inputMode="numeric" value={work.durationMin} onChange={(e) => setWork((w) => ({ ...w, durationMin: e.target.value.replace(/\D/g, "").slice(0, 3) }))} /></Field>
              <Field label="Calories"><Input inputMode="numeric" value={work.kcal} onChange={(e) => setWork((w) => ({ ...w, kcal: e.target.value.replace(/\D/g, "").slice(0, 4) }))} /></Field>
            </div>
            <Field label="Exercises, sets and reps"><Textarea rows={6} maxLength={4000} value={work.instructions} onChange={(e) => setWork((w) => ({ ...w, instructions: e.target.value }))} placeholder={"Warm-up: 5 minutes\nSquats: 3 × 12\nPush-ups: 3 × 10\nCool-down: 5 minutes"} /></Field>
          </div>
        </Block>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-4 sm:px-8 lg:pl-[calc(248px+2.5rem)] lg:pr-10">
        <div className="pointer-events-auto mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-full border border-white/10 bg-card py-2.5 pl-6 pr-2.5 shadow-2xl shadow-black/70">
          <p className={cx("min-w-0 text-sm", problem || error ? "text-muted" : "font-semibold text-white")} role="status">{error ?? problem ?? `${meals.length} meal${meals.length === 1 ? "" : "s"}${workOn ? " · workout" : ""}`}</p>
          <Button onClick={save} disabled={!!problem} loading={busy}>Save plan</Button>
        </div>
      </div>
    </>
  );
}

function Plans() {
  const { data, error, reload } = useApi("/dietitian/plan-templates");
  const [creating, setCreating] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  if (creating) return <NewPlan onCancel={() => setCreating(false)} onSaved={() => { setCreating(false); setNotice(null); reload(); }} />;

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/dietitian/plan-templates/${toRemove.id}`, { method: "DELETE" });
      setToRemove(null);
      reload();
    } catch (e) {
      setToRemove(null);
      setNotice(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: "name", header: "Plan", sort: (p) => p.name, cell: (p) => <span className="font-medium text-white">{p.name}</span> },
    {
      key: "meals", header: "Meals",
      cell: (p) => (p.meals?.length ? <span className="line-clamp-1 max-w-md text-zinc-300">{p.meals.map((m) => m.title).join(", ")}</span> : <span className="text-muted">–</span>),
    },
    { key: "workout", header: "Workout", nowrap: true, cell: (p) => (p.workout ? <span className="text-zinc-300">{p.workout.title}</span> : <span className="text-muted">–</span>) },
    { key: "remove", header: "Remove", hidden: true, align: "right", cell: (p) => <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setToRemove(p); }}>Remove</Button> },
  ];

  return (
    <>
      <PageHeader title="Plans" actions={<Button size="sm" onClick={() => setCreating(true)}><span aria-hidden="true" className="text-base leading-none">+</span> New plan</Button>} />
      {notice ? <div className="mb-4"><Alert>{notice}</Alert></div> : null}
      {error && !data ? <Alert action={<Button variant="secondary" size="sm" onClick={reload}>Retry</Button>}>{messageOf(error)}</Alert> : null}
      {!data && !error ? <PageSpinner /> : null}
      {data && data.plans.length === 0 ? (
        <EmptyState title="No plans yet" action={<Button onClick={() => setCreating(true)}>+ New plan</Button>}>Write a plan once, then add it to any client from their page.</EmptyState>
      ) : null}
      {data && data.plans.length > 0 ? (
        <ListTable label="Plans" minWidth={620} rows={data.plans} rowKey={(p) => p.id} columns={columns} defaultSort="name" noun="plan" />
      ) : null}
      <ConfirmDialog open={!!toRemove} title="Remove this plan?" message={toRemove ? `“${toRemove.name}” will be removed from your list. Clients who already have it keep it.` : ""} confirmLabel="Remove" busy={busy} onConfirm={remove} onCancel={() => setToRemove(null)} />
    </>
  );
}

export default function PlansPage() {
  const { staff } = useAuth();
  if (staff?.role !== "dietitian") {
    return (
      <>
        <PageHeader title="Plans" />
        <EmptyState title="This page is for dietitians" action={<Link href="/dashboard" className="text-sm font-semibold text-brand hover:underline">Back to the dashboard</Link>}>Each dietitian keeps their own plans.</EmptyState>
      </>
    );
  }
  return <Plans />;
}
