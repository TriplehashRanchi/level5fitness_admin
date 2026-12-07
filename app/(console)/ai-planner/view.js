"use client";

import { useEffect, useMemo, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import AdminOnly from "@/components/admin-only";
import { ListTable, PersonCell } from "@/components/table";
import { Alert, Badge, Button, PageHeader, PageSpinner, Switch, SEG_WRAP, segClass } from "@/components/ui";

const MODES = [
  { id: "ai", label: "L5 Coach, for everyone" },
  { id: "ai_unassigned", label: "L5 Coach, for members without a dietitian" },
  { id: "dietitian", label: "Dietitians only" },
];
const AUDIENCES = [
  { id: "everyone", label: "Every member" },
  { id: "plans", label: "Members on chosen membership plans" },
];
const dayText = (day) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
const timeText = (iso) => new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(iso));

/** One setting: its name and short note on the left, the choice on the right. */
function Row({ title, note, children }) {
  return (
    <div className="flex flex-col gap-3 border-b border-line py-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="max-w-md">
        <p className="text-[15px] font-semibold text-white">{title}</p>
        {note ? <p className="mt-0.5 text-xs leading-5 text-muted">{note}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Segments({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className={`${SEG_WRAP} flex-wrap !rounded-3xl`}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={segClass(value === o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The member's month: until when, why it was last written, and anything waiting or failed. */
function MonthCell({ m }) {
  if (!m.on) return <span className="text-muted">{m.why}</span>;
  const c = m.month;
  const extra = [
    c?.pending ? `Update waiting: ${c.pending}` : null,
    c?.failures ? `Last try failed (${c.failures}×): ${c.error ?? ""}` : null,
    m.today ? `Re-planned today in chat ${m.today.replans}×` : null,
  ].filter(Boolean);
  if (!c?.startsOn) {
    return (
      <div className="max-w-md">
        <Badge tone={c?.failures ? "bad" : "neutral"}>{c?.failures ? "Failed" : "Writing soon"}</Badge>
        {extra.length ? <p className="mt-1 text-xs leading-5 text-muted">{extra.join(" · ")}</p> : null}
      </div>
    );
  }
  return (
    <div className="max-w-md">
      <Badge tone={c.failures ? "bad" : c.pending ? "neutral" : "good"}>{`Planned till ${dayText(c.endsOn)}`}</Badge>
      <p className="mt-1 text-xs leading-5 text-muted">{[c.reason, c.at ? `written ${timeText(c.at)}` : null, ...extra].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

function Planner() {
  const { data, error, reload } = useApi("/admin/ai-planner");
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);
  const [problem, setProblem] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [watching, setWatching] = useState(0);

  const saved = data?.settings;
  const form = draft ?? saved;
  const changed = !!draft && JSON.stringify(draft) !== JSON.stringify(saved);
  const set = (patch) => setDraft({ ...(draft ?? saved), ...patch });

  // After "Write due plans now", the list is read again every 15 seconds for 10 minutes while months are written.
  useEffect(() => {
    if (!watching) return;
    const timer = setInterval(reload, 15_000);
    const stop = setTimeout(() => setWatching(0), 600_000);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [watching, reload]);

  const save = async () => {
    setSaving(true);
    setProblem(null);
    try {
      await api("/admin/ai-planner", { method: "PUT", body: form });
      setDraft(null);
      setNote("Saved. Members who now get AI plans get their month within about 10 minutes; members who no longer do lose the AI days ahead.");
      reload();
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setSaving(false);
    }
  };

  const runNow = async () => {
    setProblem(null);
    try {
      await api("/admin/ai-planner/run", { method: "POST" });
      setNote("Writing the months that are due (new members, changes waiting, months running out). Nobody else is written again. This list updates as they finish (about a minute and a half each).");
      setWatching((w) => w + 1);
    } catch (e) {
      setProblem(messageOf(e));
    }
  };

  const planOne = async (m) => {
    setBusyId(m.id);
    setProblem(null);
    try {
      const out = await api(`/admin/ai-planner/members/${encodeURIComponent(m.id)}/plan`, { method: "POST" });
      setNote(`${m.name || "Member"}: planned ${dayText(out.startsOn)} to ${dayText(out.endsOn)}. ${out.summary}`);
      reload();
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusyId(null);
    }
  };

  const toggleMember = async (m, on) => {
    setBusyId(m.id);
    setProblem(null);
    try {
      await api(`/admin/ai-planner/members/${encodeURIComponent(m.id)}`, { method: "PUT", body: { off: !on } });
      reload();
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo(
    () => [
      { key: "member", header: "Member", sort: (m) => m.name ?? "", cell: (m) => <PersonCell name={m.name || "Member"} sub={m.hasDietitian ? "Has a dietitian" : "No dietitian"} href={`/clients/${encodeURIComponent(m.id)}`} /> },
      { key: "month", header: "Month plan", sort: (m) => (m.on ? m.month?.endsOn ?? "0" : "zz"), cell: (m) => <MonthCell m={m} /> },
      {
        key: "ai", header: "AI plans", nowrap: true, sort: (m) => (m.aiOff ? 1 : 0),
        cell: (m) => (
          <div className="flex items-center gap-2">
            <Switch checked={!m.aiOff} onChange={(on) => toggleMember(m, on)} disabled={busyId === m.id} label={`AI plans for ${m.name || "this member"}`} />
            <span className="text-xs text-muted">{m.aiOff ? "Off" : "On"}</span>
          </div>
        ),
      },
      {
        key: "act", header: "Write again", hidden: true, align: "right",
        cell: (m) => (
          <Button variant="secondary" size="sm" loading={busyId === m.id} disabled={!m.on || !data?.enabled || (busyId && busyId !== m.id)} onClick={() => planOne(m)}>
            {m.month?.startsOn ? "Write month again" : "Plan now"}
          </Button>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busyId, data?.enabled]
  );

  if (error) return <Alert action={<Button variant="secondary" size="sm" onClick={reload}>Retry</Button>}>{messageOf(error)}</Alert>;
  if (!data || !form) return <PageSpinner />;

  const onCount = data.members.filter((m) => m.on).length;
  const plannedCount = data.members.filter((m) => m.on && m.month?.startsOn).length;

  return (
    <>
      <PageHeader
        title="AI planner"
        actions={<Button onClick={runNow} disabled={!data.enabled || form.mode === "dietitian" || changed}>Write due plans now</Button>}
      />

      {!data.enabled ? <div className="mb-4"><Alert tone="warn">The AI key is not set on the server (OPENAI_API_KEY), so no plans are written.</Alert></div> : null}
      {problem ? <div className="mb-4"><Alert>{problem}</Alert></div> : null}
      {note ? <div className="mb-4"><Alert tone="good" action={<Button variant="ghost" size="sm" onClick={() => setNote(null)}>OK</Button>}>{note}</Alert></div> : null}

      <p className="mb-2 max-w-3xl text-sm leading-6 text-muted">
        L5 Coach writes each member&apos;s meals and workouts a month at a time, in their language, around their goal, food, allergies and health (pregnancy, injury, illness, readings, a paused plan). It writes again only when that member changes something (weight by 1 kg or more, goal, food, health, targets, a pause), tells L5 Coach about a lasting problem, or their month is about to end. Nothing is rewritten on a schedule, to keep AI costs low. A day a dietitian planned is left alone, and dietitians can change any AI plan. Members can ask L5 Coach in chat to re-plan a single day, for example when they have a fever.
      </p>

      <div className="mb-8">
        <Row title="Who writes plans" note="You can move members to dietitians at any time.">
          <Segments label="Who writes plans" options={MODES} value={form.mode} onChange={(mode) => set({ mode })} />
        </Row>
        {form.mode !== "dietitian" ? (
          <>
            <Row title="Who gets AI plans" note="Choose membership plans to make AI plans part of a package.">
              <div className="flex flex-col items-start gap-3 lg:items-end">
                <Segments label="Who gets AI plans" options={AUDIENCES} value={form.audience} onChange={(audience) => set({ audience })} />
                {form.audience === "plans" ? (
                  data.membershipPlans.length ? (
                    <div className="flex flex-wrap gap-2 lg:justify-end">
                      {data.membershipPlans.map((p) => {
                        const on = form.planIds.includes(p.id);
                        return (
                          <button key={p.id} type="button" aria-pressed={on} onClick={() => set({ planIds: on ? form.planIds.filter((id) => id !== p.id) : [...form.planIds, p.id] })} className={segClass(on) + " border border-white/10"}>
                            {p.name}{p.active ? "" : " (retired)"}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-xs text-muted">No membership plans yet. Add them on the Memberships page.</span>
                  )
                ) : null}
              </div>
            </Row>
          </>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
          <p className="text-xs text-muted">Model {data.model} · {onCount} member{onCount === 1 ? "" : "s"} get AI plans · {plannedCount} with a month plan</p>
          <div className="flex gap-2">
            {changed ? <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>Discard</Button> : null}
            <Button onClick={save} loading={saving} disabled={!changed}>Save settings</Button>
          </div>
        </div>
      </div>

      <ListTable
        label="Members and their month plan"
        minWidth={900}
        rows={data.members}
        rowKey={(m) => m.id}
        columns={columns}
        defaultSort="month"
        noun="member"
        dim={(m) => !m.on}
        empty={{ title: "No members yet" }}
      />
    </>
  );
}

export default function View() {
  return (
    <AdminOnly>
      <Planner />
    </AdminOnly>
  );
}
