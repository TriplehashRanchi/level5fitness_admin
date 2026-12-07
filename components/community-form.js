"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { DIETS, GOALS, JOIN_MODES, SEXES } from "@/lib/community";
import { Alert, Avatar, Button, ConfirmDialog, cx, Field, Input, Modal, SEG_WRAP, segClass, Switch, Textarea } from "@/components/ui";

const BLANK = { name: "", description: "", rules: "", joinMode: "open", capacity: "", hosts: [], audience: {}, active: true };

/** A chip that is on or off (for picking several of a list). */
function Toggle({ on, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
        on ? "border-brand/50 bg-brand/15 text-brand" : "border-line bg-card-2 text-zinc-300 hover:border-white/20 hover:text-white"
      )}
    >
      {children}
    </button>
  );
}

/** One choice of several, as the console's segmented pills. */
function Segmented({ options, value, onChange, label }) {
  return (
    <div className={cx("flex-wrap", SEG_WRAP)} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={segClass(value === o.id)} title={o.note}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Places to pick from (with how many members gave each), plus anything typed. */
function PlacePicker({ label, value = [], options = [], onChange }) {
  const [typed, setTyped] = useState("");
  const listId = useId();
  const add = (name) => {
    const clean = name.trim();
    if (!clean || value.some((v) => v.toLowerCase() === clean.toLowerCase())) return;
    onChange([...value, clean]);
    setTyped("");
  };
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <Input
          list={listId}
          value={typed}
          placeholder="Type or pick, then Enter"
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(typed);
            }
          }}
        />
        <Button type="button" variant="secondary" onClick={() => add(typed)} disabled={!typed.trim()}>Add</Button>
      </div>
      <datalist id={listId}>
        {options.map((o) => <option key={o.name} value={o.name}>{`${o.n} ${o.n === 1 ? "member" : "members"}`}</option>)}
      </datalist>
      {value.length ? (
        <span className="mt-2 flex flex-wrap gap-1.5">
          {value.map((v) => (
            <Toggle key={v} on onClick={() => onChange(value.filter((x) => x !== v))}>
              {v} <span aria-hidden="true">×</span><span className="sr-only">Remove</span>
            </Toggle>
          ))}
        </span>
      ) : null}
    </Field>
  );
}

const toggleIn = (list = [], id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/**
 * Making or changing a community (admin only). `community` null makes a new one. `onSaved(cohort)` after a
 * save, `onDeleted()` after a delete.
 */
export default function CommunityForm({ open, community, onClose, onSaved, onDeleted }) {
  const { data: options, error: optionsError } = useApi(open ? "/admin/cohorts/options" : null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [fit, setFit] = useState(null);

  // Start from the community being changed, or a blank one, each time the dialog opens.
  const [openedFor, setOpenedFor] = useState(null);
  const key = open ? community?.id ?? "new" : null;
  if (key !== openedFor) {
    setOpenedFor(key);
    if (key) {
      setForm(community ? {
        name: community.name, description: community.description ?? "", rules: community.rules ?? "", joinMode: community.joinMode,
        capacity: community.capacity ?? "", hosts: community.hosts.map((h) => h.id), audience: community.audience ?? {}, active: community.active,
      } : BLANK);
      setProblem(null);
      setFit(null);
    }
  }

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setRule = (k, v) => setForm((f) => {
    const audience = { ...f.audience, [k]: v };
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) delete audience[k];
    return { ...f, audience };
  });
  const a = form.audience;

  // How many members the rules fit, asked again a moment after the last change.
  const audienceKey = JSON.stringify(a);
  useEffect(() => {
    if (!open) return;
    let stale = false;
    const t = setTimeout(() => {
      api("/admin/cohorts/preview", { method: "POST", body: { audience: JSON.parse(audienceKey) } })
        .then((r) => !stale && setFit(r))
        .catch(() => !stale && setFit(null));
    }, 400);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [open, audienceKey]);

  const age = (v) => (v === "" ? null : Number(v));
  const body = useMemo(() => ({
    ...form,
    capacity: form.capacity === "" ? null : Number(form.capacity),
    audience: form.audience,
  }), [form]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      const { cohort } = await api(community ? `/admin/cohorts/${community.id}` : "/admin/cohorts", { method: community ? "PUT" : "POST", body });
      onSaved(cohort);
    } catch (err) {
      setProblem(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/admin/cohorts/${community.id}`, { method: "DELETE" });
      setDeleting(false);
      onDeleted?.();
    } catch (err) {
      setProblem(messageOf(err));
      setDeleting(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={() => !busy && onClose()}
        wide
        title={community ? "Edit community" : "New community"}
        footer={
          <>
            {community ? <Button type="button" variant="danger" className="mr-auto" onClick={() => setDeleting(true)} disabled={busy}>Delete</Button> : null}
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" form="community-form" loading={busy}>{community ? "Save" : "Create community"}</Button>
          </>
        }
      >
        <form id="community-form" onSubmit={save} className="space-y-6">
          <div className="space-y-4">
            <Field label="Name"><Input value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={60} required autoFocus /></Field>
            <Field label="Description" hint="Members see it before they join."><Textarea rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={300} /></Field>
            <Field label="House rules (optional)"><Textarea rows={2} value={form.rules} onChange={(e) => set("rules", e.target.value)} maxLength={600} placeholder="Be kind. No selling. Keep health details for your dietitian." /></Field>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold text-zinc-200">Who can join</p>
            <Segmented label="Who can join" options={JOIN_MODES} value={form.joinMode} onChange={(v) => set("joinMode", v)} />
            <p className="text-xs text-muted">{JOIN_MODES.find((m) => m.id === form.joinMode)?.note}.</p>
          </div>

          <div className="space-y-4 border-t border-line pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold text-zinc-200">Who sees it</p>
              <p className="text-xs text-muted" role="status" aria-live="polite">
                {fit ? <><span className="font-semibold text-white tabular-nums">{fit.count}</span> of {fit.total} members fit these rules</> : "Counting…"}
              </p>
            </div>
            {optionsError ? <Alert>{messageOf(optionsError)}</Alert> : null}
            <div className="space-y-1.5">
              <p className="text-xs text-muted">Goal</p>
              <div className="flex flex-wrap gap-1.5">{Object.entries(GOALS).map(([id, label]) => <Toggle key={id} on={!!a.goals?.includes(id)} onClick={() => setRule("goals", toggleIn(a.goals, id))}>{label}</Toggle>)}</div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-muted">Sex</p>
              <div className="flex flex-wrap gap-1.5">{Object.entries(SEXES).map(([id, label]) => <Toggle key={id} on={!!a.sexes?.includes(id)} onClick={() => setRule("sexes", toggleIn(a.sexes, id))}>{label}</Toggle>)}</div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Age from"><Input type="number" min={13} max={100} value={a.ageMin ?? ""} onChange={(e) => setRule("ageMin", age(e.target.value))} placeholder="Any" /></Field>
              <Field label="Age to"><Input type="number" min={13} max={100} value={a.ageMax ?? ""} onChange={(e) => setRule("ageMax", age(e.target.value))} placeholder="Any" /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <PlacePicker label="States" value={a.states} options={options?.states} onChange={(v) => setRule("states", v)} />
              <PlacePicker label="Cities" value={a.cities} options={options?.cities} onChange={(v) => setRule("cities", v)} />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-muted">Gym</p>
              <Segmented label="Gym" value={a.gym ?? null} onChange={(v) => setRule("gym", v)} options={[{ id: null, label: "Any" }, { id: true, label: "Goes to a gym" }, { id: false, label: "Trains at home" }]} />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-muted">Diet</p>
              <div className="flex flex-wrap gap-1.5">{Object.entries(DIETS).map(([id, label]) => <Toggle key={id} on={!!a.diets?.includes(id)} onClick={() => setRule("diets", toggleIn(a.diets, id))}>{label}</Toggle>)}</div>
            </div>
            {options?.dietitians?.length ? (
              <div className="space-y-1.5">
                <p className="text-xs text-muted">Only clients of</p>
                <div className="flex flex-wrap gap-1.5">
                  {options.dietitians.map((d) => (
                    <Toggle key={d.id} on={!!a.dietitians?.includes(d.id)} onClick={() => setRule("dietitians", toggleIn(a.dietitians, d.id))}>
                      <Avatar name={d.name || d.email} image={d.image} size={18} />{d.name || d.email}
                    </Toggle>
                  ))}
                </div>
              </div>
            ) : null}
            {options?.plans?.length ? (
              <div className="space-y-1.5">
                <p className="text-xs text-muted">Only members on</p>
                <div className="flex flex-wrap gap-1.5">
                  {options.plans.map((p) => (
                    <Toggle key={p.id} on={!!a.plans?.includes(p.id)} onClick={() => setRule("plans", toggleIn(a.plans, p.id))}>{p.name}{p.active ? "" : " (off)"}</Toggle>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="text-xs leading-5 text-muted">Nothing picked in a row means it does not narrow anything. Members who have not answered a question are left out by a rule on it. Invitations are not limited by the rules.</p>
          </div>

          <div className="space-y-4 border-t border-line pt-5">
            <p className="text-xs leading-5 text-muted">A new community starts with two groups: Announcements (only the team writes) and General (everyone). Add or change groups on its Groups tab.</p>
            <Field label="Size limit (optional)" hint="Empty for no limit.">
              <Input type="number" min={2} max={100000} value={form.capacity} onChange={(e) => set("capacity", e.target.value)} placeholder="No limit" className="sm:max-w-48" />
            </Field>
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-zinc-200">Hosts</p>
              <p className="text-xs text-muted">Dietitians who run it: approve requests, invite their clients, mute and remove people, add missions.</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(options?.dietitians ?? []).map((d) => (
                  <Toggle key={d.id} on={form.hosts.includes(d.id)} onClick={() => set("hosts", toggleIn(form.hosts, d.id))}>
                    <Avatar name={d.name || d.email} image={d.image} size={18} />{d.name || d.email}
                  </Toggle>
                ))}
                {options && !options.dietitians.length ? <p className="text-xs text-muted">No dietitians yet.</p> : null}
              </div>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-zinc-200">Active</p>
                <p className="text-xs text-muted">Switched off, members do not see it; everything is kept.</p>
              </div>
              <Switch checked={form.active} onChange={(v) => set("active", v)} label="Active" />
            </div>
          </div>
          {problem ? <Alert>{problem}</Alert> : null}
        </form>
      </Modal>
      <ConfirmDialog
        open={deleting}
        title="Delete this community?"
        message="Its groups and their messages, its missions and their leaderboards are deleted for good, and every member leaves it. To keep everything, switch it off instead."
        confirmLabel="Delete for good"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(false)}
      />
    </>
  );
}
