"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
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
        on ? "border-brand/50 bg-brand/15 text-brand" : "border-line bg-card-2 text-fg-3 hover:border-fg/20 hover:text-fg"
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

/** One answer of a few, each with a line saying what it means. */
function Choices({ options, value, onChange, label }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-xl border border-line" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={cx("flex w-full items-center gap-3 px-4 py-3 text-left transition-colors", value === o.id ? "bg-brand/[0.07]" : "hover:bg-fg/[0.03]")}>
          <span aria-hidden="true" className={cx("size-4 shrink-0 rounded-full border", value === o.id ? "border-[5px] border-brand" : "border-fg/25")} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-fg">{o.label}</span>
            <span className="block text-xs text-muted">{o.note}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** A line that opens more fields. */
function More({ open, onToggle, children }) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className="flex items-center gap-1.5 text-sm font-semibold text-brand">
      {children}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cx("transition-transform", open && "rotate-180")}><path d="M6 9l6 6 6-6" /></svg>
    </button>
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

const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_PICTURE = 5 * 1024 * 1024;

/**
 * The community's picture, as members see it in the app (a rounded square). `value` is
 * { file, url } for a new pick, { url } for the one it has, or null for none.
 */
function PicturePicker({ value, onChange, onProblem }) {
  const input = useRef(null);
  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!PICTURE_TYPES.includes(file.type)) return onProblem("Choose a JPG, PNG or WebP picture.");
    if (file.size > MAX_PICTURE) return onProblem("The picture is larger than 5 MB.");
    onProblem(null);
    onChange({ file, url: URL.createObjectURL(file) });
  };
  return (
    <div className="flex items-center gap-4">
      <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-[22px] border border-line bg-card-2">
        {value?.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview or a short-lived storage link
          <img src={value.url} alt="" className="size-full object-cover" />
        ) : (
          <span className="text-xs text-muted">No picture</span>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold text-fg-2">Picture</p>
        <p className="text-xs text-muted">Members see it on the community and its groups. Square works best; JPG, PNG or WebP, up to 5 MB.</p>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => input.current?.click()}>{value?.url ? "Change" : "Choose picture"}</Button>
          {value?.url ? <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>Remove</Button> : null}
        </div>
        <input ref={input} type="file" accept={PICTURE_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick} />
      </div>
    </div>
  );
}

/** A community's picture (a rounded square, as in the app), or its first letter without one. */
export function CommunityThumb({ community, size = 40 }) {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden border border-line bg-card-2 font-semibold text-muted" style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), fontSize: size * 0.4 }}>
      {community.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- a short-lived storage link
        <img src={community.image} alt="" className="size-full object-cover" />
      ) : (
        (community.name?.trim()[0] ?? "").toUpperCase()
      )}
    </span>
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
  const [picture, setPicture] = useState(null);
  // What is unfolded: the rules about who sees it, their rarer filters, and the other settings.
  const [limited, setLimited] = useState(false);
  const [moreFilters, setMoreFilters] = useState(false);
  const [moreSettings, setMoreSettings] = useState(false);
  /** The file already in storage, so that trying again after a refused save does not upload it twice. */
  const uploaded = useRef(null);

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
      const rules = Object.keys(community?.audience ?? {});
      setLimited(rules.length > 0);
      setMoreFilters(rules.some((k) => !["goals", "sexes", "ageMin", "ageMax"].includes(k)));
      setMoreSettings(false);
      setPicture(community?.image ? { url: community.image } : null);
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

  /** The picture's key to save: a new pick is sent straight to storage first; undefined keeps the one it has. */
  const pictureKey = async () => {
    if (!picture) return community?.imageKey ? null : undefined;
    if (!picture.file) return undefined;
    if (uploaded.current?.file === picture.file) return uploaded.current.key;
    const started = await api("/admin/cohorts/image", { method: "POST", body: { contentType: picture.file.type, size: picture.file.size } });
    const res = await fetch(started.uploadUrl, { method: "PUT", headers: started.headers, body: picture.file }).catch(() => null);
    if (!res?.ok) throw new Error("The picture could not be uploaded. Check your connection and try again.");
    uploaded.current = { file: picture.file, key: started.key };
    return started.key;
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      const imageKey = await pictureKey();
      const { cohort } = await api(community ? `/admin/cohorts/${community.id}` : "/admin/cohorts", { method: community ? "PUT" : "POST", body: { ...body, imageKey } });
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
          <PicturePicker value={picture} onChange={setPicture} onProblem={setProblem} />
          <div className="space-y-4">
            <Field label="Name"><Input value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={60} required autoFocus /></Field>
            <Field label="Description" hint="Members see it before they join."><Textarea rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={300} /></Field>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold text-fg-2">How do people join?</p>
            <Choices label="How do people join?" options={JOIN_MODES} value={form.joinMode} onChange={(v) => set("joinMode", v)} />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold text-fg-2">Who can see it?</p>
            <Choices
              label="Who can see it?"
              value={limited}
              onChange={(v) => {
                setLimited(v);
                if (!v) set("audience", {});
              }}
              options={[{ id: false, label: "All members", note: "Everyone using the app" }, { id: true, label: "Only some members", note: "Choose by goal, age, place and more" }]}
            />
          </div>

          {limited ? (
            <div className="space-y-4">
              <p className="text-xs text-muted" role="status" aria-live="polite">
                {fit ? <><span className="font-semibold text-fg tabular-nums">{fit.count}</span> of {fit.total} members match</> : "Counting…"}
              </p>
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
              <More open={moreFilters} onToggle={() => setMoreFilters((v) => !v)}>More filters</More>
              {moreFilters ? (
                <div className="space-y-4">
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
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-4 border-t border-line pt-5">
            <More open={moreSettings} onToggle={() => setMoreSettings((v) => !v)}>More settings (hosts, rules, limit)</More>
            {moreSettings ? (
              <div className="space-y-5">
                <Field label="House rules (optional)"><Textarea rows={2} value={form.rules} onChange={(e) => set("rules", e.target.value)} maxLength={600} placeholder="Be kind. No selling. Keep health details for your dietitian." /></Field>
                <Field label="Size limit (optional)" hint="Empty for no limit.">
                  <Input type="number" min={2} max={100000} value={form.capacity} onChange={(e) => set("capacity", e.target.value)} placeholder="No limit" className="sm:max-w-48" />
                </Field>
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold text-fg-2">Hosts</p>
                  <p className="text-xs text-muted">Dietitians who run this community.</p>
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
                    <p className="text-sm font-semibold text-fg-2">Active</p>
                    <p className="text-xs text-muted">Switched off, members do not see it; everything is kept.</p>
                  </div>
                  <Switch checked={form.active} onChange={(v) => set("active", v)} label="Active" />
                </div>
              </div>
            ) : null}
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
