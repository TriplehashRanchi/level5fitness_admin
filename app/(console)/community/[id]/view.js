"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/use-api";
import { audienceSummary, CHAT_MODES, joinLabel, joinTone, mutedNow, mutedText, shortDate } from "@/lib/community";
import CommunityForm from "@/components/community-form";
import { ListTable, PersonCell } from "@/components/table";
import { Alert, Badge, Button, buttonClass, ConfirmDialog, cx, Field, Input, Modal, PageSpinner, SEG_WRAP, segClass, Select, Switch, Textarea } from "@/components/ui";

const TABS = [
  { id: "groups", label: "Groups" },
  { id: "members", label: "Members" },
  { id: "requests", label: "Requests" },
  { id: "invited", label: "Invited" },
  { id: "invite", label: "Invite" },
  { id: "missions", label: "Missions" },
];
/** How long a mute lasts. 0 = until someone unmutes them. */
const MUTES = [
  { hours: 24, label: "24 hours" },
  { hours: 24 * 7, label: "7 days" },
  { hours: 0, label: "Until unmuted" },
];
const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const BLANK_GROUP = { name: "", description: "", chatMode: "everyone" };
const BLANK_MISSION = { title: "", description: "", metric: "steps", goal: "", startsOn: today(), endsOn: inDays(30), active: true };

/** Their community name first (what others see), their real name and email under it (staff only). */
function Person({ p }) {
  return <PersonCell name={p.displayName || p.name} image={p.image} sub={p.displayName ? `${p.name || ""}${p.email ? ` · ${p.email}` : ""}` : p.email} />;
}

function MissionStatus({ m }) {
  if (!m.active) return <Badge>Off</Badge>;
  if (m.upcoming) return <Badge tone="sky">Starts {shortDate(m.startsOn)}</Badge>;
  if (m.ended) return <Badge>Finished</Badge>;
  return <Badge tone="good">{m.daysLeft === 0 ? "Last day" : `${m.daysLeft} days left`}</Badge>;
}

/** Members who could be invited: the rules fit them (or everyone, when asked) and they are not in yet. */
function InviteTab({ id, onInvited }) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [everyone, setEveryone] = useState(false);
  const [chosen, setChosen] = useState([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);
  const { data, latest, error, refreshing, reload } = useApi(`/dietitian/community/${id}/candidates?q=${encodeURIComponent(debounced)}${everyone ? "&all=1" : ""}`);
  const shown = data ?? latest;
  const rows = shown?.candidates ?? [];
  const toggle = (memberId) => setChosen((list) => (list.includes(memberId) ? list.filter((x) => x !== memberId) : [...list, memberId]));
  const allOn = rows.length > 0 && rows.every((r) => chosen.includes(r.memberId));

  const invite = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const { invited } = await api(`/dietitian/community/${id}/invite`, { method: "POST", body: { memberIds: chosen } });
      setChosen([]);
      reload();
      onInvited(invited);
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "pick", header: <input type="checkbox" aria-label="Choose everyone shown" checked={allOn} onChange={() => setChosen(allOn ? [] : rows.map((r) => r.memberId))} className="h-4 w-4 accent-[#3ddc68]" />,
      cell: (r) => <input type="checkbox" aria-label={`Choose ${r.name || r.email}`} checked={chosen.includes(r.memberId)} onChange={() => toggle(r.memberId)} className="h-4 w-4 accent-[#3ddc68]" />,
    },
    { key: "name", header: "Member", sort: (r) => r.name, cell: (r) => <PersonCell name={r.name} email={r.email} image={r.image} /> },
    { key: "fits", header: "Rules", nowrap: true, sort: (r) => Number(r.fits), cell: (r) => (r.fits ? <Badge tone="good">Fits</Badge> : <Badge tone="warn">Outside the rules</Badge>) },
  ];

  return (
    <>
      {error ? <div className="mb-4"><Alert>{messageOf(error)}</Alert></div> : null}
      {problem ? <div className="mb-4"><Alert>{problem}</Alert></div> : null}
      {!shown && !error ? <PageSpinner /> : null}
      {shown ? (
        <ListTable
          label="Members to invite"
          minWidth={640}
          rows={rows}
          rowKey={(r) => r.memberId}
          columns={columns}
          search={{ value: query, onChange: setQuery, placeholder: "Search name or email" }}
          busy={refreshing}
          toolbar={
            <label className="flex items-center gap-2.5 text-sm text-zinc-300">
              <Switch checked={everyone} onChange={setEveryone} label="Include members outside the rules" />
              Include members outside the rules
            </label>
          }
          action={<Button onClick={invite} disabled={!chosen.length} loading={busy}>{chosen.length ? `Invite ${chosen.length}` : "Invite"}</Button>}
          onOpen={(r) => toggle(r.memberId)}
          selected={(r) => chosen.includes(r.memberId)}
          noun="member"
          count={rows.length}
          total={shown.total > rows.length ? shown.total : undefined}
          empty={{ title: debounced ? "Nobody matches" : "Nobody to invite", text: everyone ? "Everyone is already in, invited or asked to join." : "Nobody else fits the rules. Switch on \"Include members outside the rules\" to see everyone." }}
        />
      ) : null}
    </>
  );
}

function Community() {
  const { id } = useParams();
  const router = useRouter();
  const { staff } = useAuth();
  const isAdmin = staff.role === "admin";
  const { data, error, reload } = useApi(`/dietitian/community/${id}`);
  const { data: options } = useApi(isAdmin ? "/admin/cohorts/options" : null);
  const [tab, setTab] = useState("groups");
  const [notice, setNotice] = useState(null);
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(null);
  const [person, setPerson] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [editing, setEditing] = useState(false);
  const [mission, setMission] = useState(null);
  const [group, setGroup] = useState(null);

  const names = useMemo(() => ({
    dietitians: Object.fromEntries((options?.dietitians ?? []).map((d) => [d.id, d.name || d.email])),
    plans: Object.fromEntries((options?.plans ?? []).map((p) => [p.id, p.name])),
  }), [options]);

  const c = data?.community;
  const people = useMemo(() => data?.people ?? [], [data]);
  const byStatus = (s) => people.filter((p) => p.status === s);
  const members = byStatus("active");
  const requests = byStatus("requested");
  const invited = byStatus("invited");

  /** Runs a change, says how it went, and reads the community again. */
  const act = async (key, fn, done) => {
    setBusy(key);
    setProblem(null);
    setNotice(null);
    try {
      await fn();
      if (done) setNotice(done);
      reload();
      return true;
    } catch (e) {
      setProblem(messageOf(e));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const base = `/dietitian/community/${id}`;
  const who = (p) => p.displayName || p.name || p.email;
  const approve = (p) => act(`a:${p.memberId}`, () => api(`${base}/people/${encodeURIComponent(p.memberId)}/approve`, { method: "POST" }), `${who(p)} is in.`);
  const drop = (p, done) => act(`d:${p.memberId}`, () => api(`${base}/people/${encodeURIComponent(p.memberId)}`, { method: "DELETE" }), done);
  const mute = (p, hours) =>
    act(`m:${p.memberId}`, () => api(`${base}/people/${encodeURIComponent(p.memberId)}/mute`, { method: "PUT", body: { hours } }), hours === null ? `${who(p)} can write again.` : `${who(p)} is muted.`).then((ok) => ok && setPerson(null));

  const moveGroup = (g, step) => act(`mv:${g.id}`, () => api(`${base}/groups/${g.id}/move`, { method: "POST", body: { step } }));

  if (error) return <Alert>{error.status === 404 ? "This community was not found, or you do not host it." : messageOf(error)}</Alert>;
  if (!data) return <PageSpinner />;

  const memberColumns = [
    { key: "name", header: "Member", sort: (p) => who(p), cell: (p) => <Person p={p} /> },
    { key: "joined", header: "Joined", nowrap: true, sort: (p) => p.joinedAt, cell: (p) => shortDate(p.joinedAt) },
    {
      key: "state", header: "Status",
      cell: (p) => (
        <span className="flex flex-wrap gap-1.5">
          {mutedNow(p.mutedUntil) ? <Badge tone="warn">{mutedText(p.mutedUntil)}</Badge> : null}
          {!p.fits ? <Badge tone="sky" >No longer fits the rules</Badge> : null}
          {!mutedNow(p.mutedUntil) && p.fits ? <span className="text-muted">–</span> : null}
        </span>
      ),
    },
    { key: "act", header: "Manage", hidden: true, align: "right", cell: (p) => <Button size="sm" variant="secondary" onClick={() => setPerson(p)}>Manage</Button> },
  ];
  const requestColumns = [
    { key: "name", header: "Member", sort: (p) => who(p), cell: (p) => <Person p={p} /> },
    { key: "since", header: "Asked", nowrap: true, sort: (p) => p.since, cell: (p) => shortDate(p.since) },
    { key: "fits", header: "Rules", nowrap: true, cell: (p) => (p.fits ? <Badge tone="good">Fits</Badge> : <Badge tone="warn">Outside the rules</Badge>) },
    {
      key: "act", header: "Actions", hidden: true, align: "right",
      cell: (p) => (
        <span className="inline-flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => drop(p, `${who(p)}'s request was declined.`)} loading={busy === `d:${p.memberId}`}>Decline</Button>
          <Button size="sm" onClick={() => approve(p)} loading={busy === `a:${p.memberId}`}>Approve</Button>
        </span>
      ),
    },
  ];
  const invitedColumns = [
    { key: "name", header: "Member", sort: (p) => who(p), cell: (p) => <Person p={p} /> },
    { key: "by", header: "Invited by", cell: (p) => p.invitedBy || (isAdmin ? "The admin" : "–") },
    { key: "since", header: "Invited", nowrap: true, sort: (p) => p.since, cell: (p) => shortDate(p.since) },
    { key: "act", header: "Actions", hidden: true, align: "right", cell: (p) => <Button size="sm" variant="secondary" onClick={() => drop(p, `The invitation to ${who(p)} was withdrawn.`)} loading={busy === `d:${p.memberId}`}>Withdraw</Button> },
  ];
  const groups = data.groups ?? [];
  const groupColumns = [
    {
      key: "name", header: "Group",
      cell: (g) => (
        <div className="max-w-md">
          <p className="truncate font-semibold text-white">{g.name}</p>
          {g.description ? <p className="truncate text-xs text-muted">{g.description}</p> : null}
        </div>
      ),
    },
    { key: "mode", header: "Who writes", nowrap: true, cell: (g) => (g.chatMode === "staff" ? <Badge tone="sky">Team only</Badge> : <Badge tone="good">Everyone</Badge>) },
    { key: "last", header: "Last message", nowrap: true, cell: (g) => (g.last ? shortDate(g.last.createdAt) : <span className="text-muted">None yet</span>) },
    {
      key: "order", header: "Order", hidden: true, nowrap: true,
      cell: (g) => {
        const i = groups.indexOf(g);
        return (
          <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
            <Button size="sm" variant="secondary" aria-label={`Move ${g.name} up`} disabled={i === 0 || !!busy} onClick={() => moveGroup(g, -1)}>↑</Button>
            <Button size="sm" variant="secondary" aria-label={`Move ${g.name} down`} disabled={i === groups.length - 1 || !!busy} onClick={() => moveGroup(g, 1)}>↓</Button>
          </span>
        );
      },
    },
    {
      key: "act", header: "Actions", hidden: true, align: "right",
      cell: (g) => (
        <span className="inline-flex gap-2" onClick={(e) => e.stopPropagation()}>
          <Link href={`/messages?with=${encodeURIComponent(`group:${g.id}`)}`} className={buttonClass("secondary", "sm")}>Open chat</Link>
          <Button size="sm" variant="secondary" onClick={() => setGroup({ id: g.id, name: g.name, description: g.description ?? "", chatMode: g.chatMode })}>Edit</Button>
        </span>
      ),
    },
  ];
  const missionColumns = [
    { key: "title", header: "Mission", sort: (m) => m.title, cell: (m) => <div className="max-w-sm"><p className="truncate font-semibold text-white">{m.title}</p>{m.description ? <p className="truncate text-xs text-muted">{m.description}</p> : null}</div> },
    { key: "goal", header: "Goal", nowrap: true, cell: (m) => `${m.goal.toLocaleString()} ${m.unit}` },
    { key: "dates", header: "Dates", nowrap: true, sort: (m) => m.startsOn, cell: (m) => `${shortDate(m.startsOn)} – ${shortDate(m.endsOn)}` },
    { key: "joined", header: "Joined", nowrap: true, align: "right", sort: (m) => m.joined, cell: (m) => m.joined },
    { key: "status", header: "Status", nowrap: true, cell: (m) => <MissionStatus m={m} /> },
  ];

  const counts = { groups: groups.length, members: members.length, requests: requests.length, invited: invited.length, missions: data.missions.length };

  return (
    <>
      <Link href="/community" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-white">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        Community
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{c.name}</h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge tone={joinTone(c.joinMode)}>{joinLabel(c.joinMode)}</Badge>
            {!c.active ? <Badge>Off</Badge> : null}
            <span className="tabular-nums">{c.members}{c.capacity ? ` / ${c.capacity}` : ""} {c.members === 1 ? "member" : "members"}</span>
            <span aria-hidden="true">·</span>
            <span className="max-w-xl truncate" title={audienceSummary(c.audience, names)}>{audienceSummary(c.audience, names)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.canEdit ? <Button onClick={() => setEditing(true)}>Edit</Button> : null}
        </div>
      </div>

      <div className={cx("mb-5", SEG_WRAP)} role="tablist" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setNotice(null); setProblem(null); }} className={segClass(tab === t.id)}>
            {t.label}
            {counts[t.id] ? <span className={cx("ml-1.5 tabular-nums", t.id === "requests" && tab !== t.id ? "text-warn" : "opacity-70")}>{counts[t.id]}</span> : null}
          </button>
        ))}
      </div>

      {notice ? <div className="mb-4"><Alert tone="good">{notice}</Alert></div> : null}
      {problem ? <div className="mb-4"><Alert>{problem}</Alert></div> : null}

      {tab === "groups" ? (
        <ListTable label="Groups" minWidth={820} rows={groups} rowKey={(g) => g.id} columns={groupColumns} noun="group"
          action={<Button onClick={() => setGroup(BLANK_GROUP)}>New group</Button>}
          onOpen={(g) => setGroup({ id: g.id, name: g.name, description: g.description ?? "", chatMode: g.chatMode })}
          empty={{ title: "No groups yet", text: "Members talk inside groups. Add one, like \"General\" for everyone or \"Announcements\" for the team only." }} />
      ) : null}
      {tab === "members" ? (
        <ListTable label="Members" minWidth={760} rows={members} rowKey={(p) => p.memberId} columns={memberColumns} defaultSort="name" noun="member" onOpen={setPerson}
          empty={{ title: "No members yet", text: c.joinMode === "invite" ? "Invite people from the Invite tab." : "Members the rules fit can find and join it in the app." }} />
      ) : null}
      {tab === "requests" ? (
        <ListTable label="Requests" minWidth={760} rows={requests} rowKey={(p) => p.memberId} columns={requestColumns} defaultSort="since" noun="request"
          empty={{ title: "No requests waiting", text: c.joinMode === "request" ? "When someone asks to join, they wait here for you." : "People join this community without asking." }} />
      ) : null}
      {tab === "invited" ? (
        <ListTable label="Invited" minWidth={760} rows={invited} rowKey={(p) => p.memberId} columns={invitedColumns} defaultSort="-since" noun="invitation"
          empty={{ title: "No invitations open", text: "Invitations that were not answered yet show here." }} />
      ) : null}
      {tab === "invite" ? <InviteTab id={id} onInvited={(n) => { setNotice(n ? `${n} ${n === 1 ? "person was" : "people were"} invited. They see it in the app.` : "Nobody new to invite."); reload(); }} /> : null}
      {tab === "missions" ? (
        <ListTable label="Missions" minWidth={820} rows={data.missions} rowKey={(m) => m.id} columns={missionColumns} defaultSort="-dates" noun="mission"
          action={<Button onClick={() => setMission(BLANK_MISSION)}>New mission</Button>}
          onOpen={(m) => setMission({ id: m.id, title: m.title, description: m.description ?? "", metric: m.metric, goal: String(m.goal), startsOn: m.startsOn, endsOn: m.endsOn, active: m.active })}
          empty={{ title: "No missions yet", text: "A mission counts something everyone does (steps, days trained…) between two dates, with a leaderboard." }} />
      ) : null}

      {/* One member: mute for a while, unmute, or take them out. */}
      <Modal
        open={!!person}
        onClose={() => setPerson(null)}
        title={person ? who(person) : ""}
        footer={<Button variant="secondary" onClick={() => setPerson(null)}>Close</Button>}
      >
        {person ? (
          <div className="space-y-5">
            <p className="text-sm text-muted">{person.name}{person.email ? ` · ${person.email}` : ""} · joined {shortDate(person.joinedAt)}</p>
            <div className="space-y-2">
              <p className="text-sm font-semibold text-zinc-200">{mutedNow(person.mutedUntil) ? mutedText(person.mutedUntil) : "Mute"}</p>
              <p className="text-xs text-muted">A muted member still reads every group but cannot write in any.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {mutedNow(person.mutedUntil) ? (
                  <Button size="sm" onClick={() => mute(person, null)} loading={busy === `m:${person.memberId}`}>Unmute</Button>
                ) : (
                  MUTES.map((m) => <Button key={m.hours} size="sm" variant="secondary" onClick={() => mute(person, m.hours)} disabled={!!busy}>{m.label}</Button>)
                )}
              </div>
            </div>
            <div className="space-y-2 border-t border-line pt-4">
              <p className="text-sm font-semibold text-zinc-200">Remove from the community</p>
              <p className="text-xs text-muted">They leave its groups and missions. They can join again if the rules allow it.</p>
              <Button size="sm" variant="danger" onClick={() => setRemoving(person)}>Remove</Button>
            </div>
          </div>
        ) : null}
      </Modal>
      <ConfirmDialog
        open={!!removing}
        title={removing ? `Remove ${who(removing)}?` : ""}
        message="They leave this community, its groups and its missions at once."
        confirmLabel="Remove"
        busy={!!busy}
        onConfirm={async () => {
          const p = removing;
          if (await drop(p, `${who(p)} was removed.`)) {
            setRemoving(null);
            setPerson(null);
          } else setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />

      <GroupForm
        group={group}
        base={base}
        onClose={() => setGroup(null)}
        onDone={(text) => {
          setGroup(null);
          setNotice(text);
          reload();
        }}
      />

      <MissionForm
        mission={mission}
        metrics={data.metrics}
        base={base}
        onClose={() => setMission(null)}
        onSaved={(isNew) => {
          setMission(null);
          setNotice(isNew ? "The mission was added. Members see it in the community." : "The mission was saved.");
          reload();
        }}
      />

      {data.canEdit ? (
        <CommunityForm
          open={editing}
          community={c}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); setNotice("Saved."); reload(); }}
          onDeleted={() => router.push("/community")}
        />
      ) : null}
    </>
  );
}

/** Adds a group to the community, or changes or deletes one. */
function GroupForm({ group, base, onClose, onDone }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [openedFor, setOpenedFor] = useState(null);
  if (group !== openedFor) {
    setOpenedFor(group);
    setForm(group);
    setProblem(null);
    setDeleting(false);
  }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      const { id, ...rest } = form;
      await api(id ? `${base}/groups/${id}` : `${base}/groups`, { method: id ? "PUT" : "POST", body: rest });
      onDone(id ? "The group was saved." : `${rest.name.trim()} was added. Members of the community see it in the app.`);
    } catch (err) {
      setProblem(messageOf(err));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api(`${base}/groups/${form.id}`, { method: "DELETE" });
      onDone(`${form.name} was deleted.`);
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
        open={!!group && !deleting}
        onClose={() => !busy && onClose()}
        title={group?.id ? "Edit group" : "New group"}
        footer={
          <>
            {group?.id ? <Button variant="danger" className="mr-auto" onClick={() => setDeleting(true)} disabled={busy}>Delete</Button> : null}
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" form="group-form" loading={busy}>{group?.id ? "Save" : "Add group"}</Button>
          </>
        }
      >
        {form ? (
          <form id="group-form" onSubmit={save} className="space-y-4">
            <Field label="Name"><Input value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={40} required autoFocus placeholder="Recipes" /></Field>
            <Field label="What it is for (optional)"><Textarea rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={200} placeholder="Share what you cooked today" /></Field>
            <div className="space-y-2">
              <p className="text-sm font-semibold text-zinc-200">Who can write</p>
              <div className={SEG_WRAP} role="radiogroup" aria-label="Who can write">
                {CHAT_MODES.map((m) => (
                  <button key={m.id} type="button" role="radio" aria-checked={form.chatMode === m.id} onClick={() => set("chatMode", m.id)} className={segClass(form.chatMode === m.id)}>{m.label}</button>
                ))}
              </div>
              <p className="text-xs text-muted">{CHAT_MODES.find((m) => m.id === form.chatMode)?.note}. Everyone in the community can read it.</p>
            </div>
            {problem ? <Alert>{problem}</Alert> : null}
          </form>
        ) : null}
      </Modal>
      <ConfirmDialog
        open={deleting}
        title={form ? `Delete ${form.name}?` : ""}
        message="The group and all its messages are deleted for everyone. This cannot be undone."
        confirmLabel="Delete"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(false)}
      />
    </>
  );
}

function MissionForm({ mission, metrics, base, onClose, onSaved }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [openedFor, setOpenedFor] = useState(null);
  if (mission !== openedFor) {
    setOpenedFor(mission);
    setForm(mission);
    setProblem(null);
  }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      const { id, ...rest } = form;
      await api(id ? `${base}/missions/${id}` : `${base}/missions`, { method: id ? "PUT" : "POST", body: { ...rest, goal: Number(rest.goal) } });
      onSaved(!id);
    } catch (err) {
      setProblem(messageOf(err));
    } finally {
      setBusy(false);
    }
  };
  const unit = form ? metrics?.[form.metric]?.unit : "";
  return (
    <Modal
      open={!!mission}
      onClose={() => !busy && onClose()}
      wide
      title={mission?.id ? "Edit mission" : "New mission"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="mission-form" loading={busy}>{mission?.id ? "Save" : "Add mission"}</Button>
        </>
      }
    >
      {form ? (
        <form id="mission-form" onSubmit={save} className="space-y-4">
          <Field label="Title"><Input value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={80} required autoFocus placeholder="December step challenge" /></Field>
          <Field label="Description (optional)"><Textarea rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={300} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="What it counts">
              <Select value={form.metric} onChange={(e) => set("metric", e.target.value)} aria-label="What it counts">
                {Object.entries(metrics ?? {}).map(([id, m]) => <option key={id} value={id}>{m.label}</option>)}
              </Select>
            </Field>
            <Field label={`Goal${unit ? ` (${unit})` : ""}`}><Input type="number" min={1} max={10000000} value={form.goal} onChange={(e) => set("goal", e.target.value)} required /></Field>
            <Field label="Starts"><Input type="date" value={form.startsOn} onChange={(e) => set("startsOn", e.target.value)} required /></Field>
            <Field label="Ends"><Input type="date" value={form.endsOn} min={form.startsOn} onChange={(e) => set("endsOn", e.target.value)} required /></Field>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-zinc-200">Active</p>
              <p className="text-xs text-muted">Switched off, members do not see it.</p>
            </div>
            <Switch checked={form.active} onChange={(v) => set("active", v)} label="Active" />
          </div>
          {problem ? <Alert>{problem}</Alert> : null}
        </form>
      ) : null}
    </Modal>
  );
}

export default function CommunityDetailPage() {
  return <Community />;
}
