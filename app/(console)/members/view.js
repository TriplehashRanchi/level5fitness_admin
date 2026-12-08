"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, messageOf } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useChatInbox } from "@/lib/chat-inbox";
import { adherencePercent, fmtKg, GOAL_LABEL } from "@/lib/body";
import AdminOnly from "@/components/admin-only";
import { Chevron, ListTable, MeterCell, PersonCell } from "@/components/table";
import { Alert, Badge, Button, ConfirmDialog, cx, PageSpinner, Popup } from "@/components/ui";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "unassigned", label: "Unassigned" },
  { id: "assigned", label: "With a dietitian" },
];

/** The dietitian picker as a small pill: dashed and amber while nobody is assigned. */
function AssignSelect({ label, value, onChange, disabled, children }) {
  return (
    <span className="relative inline-block">
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cx(
          "h-8 w-44 appearance-none truncate rounded-lg border bg-transparent pl-3 pr-8 text-xs font-semibold transition-colors disabled:opacity-50",
          value ? "border-line text-fg hover:border-fg/25" : "border-dashed border-warn/50 text-warn hover:border-warn"
        )}
      >
        {children}
      </select>
      <svg className={cx("pointer-events-none absolute right-3 top-1/2 -translate-y-1/2", value ? "text-muted" : "text-warn")} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </span>
  );
}

const nameOf = (m) => m.name || m.email;

/** How a bulk assignment went: a white alert that slides in from the right, with a bar counting down. */
function Toast({ tone, text, note, onClose }) {
  const good = tone === "good";
  return (
    <div role="status" className="toast-in fixed right-5 top-20 z-50 w-[min(22rem,calc(100vw-2.5rem))] overflow-hidden rounded-xl border border-line bg-card shadow-[0_12px_32px_rgba(16,40,26,0.16)]">
      <div className="flex items-start gap-3 py-3.5 pl-4 pr-2.5">
        <span className={cx("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white", good ? "bg-brand" : "bg-accent")} aria-hidden="true">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d={good ? "M5 12.5l4.5 4.5L19 7.5" : "M12 6v7M12 18h.01"} /></svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-5 text-fg">{text}</p>
          {note ? <p className="mt-0.5 text-xs leading-5 text-muted">{note}</p> : null}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-fg/8 hover:text-fg">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div className={cx("toast-timer h-[3px]", good ? "bg-brand" : "bg-accent")} aria-hidden="true" />
    </div>
  );
}

/**
 * Asked before a bulk assignment would take members from another dietitian: yes moves them, no leaves every
 * one of them where they are (the ones without a dietitian can still be assigned on their own).
 */
function ReassignConfirm({ review, toName, busy, onCancel, onMove, onSkip }) {
  const { conflicts, free, already } = review;
  const n = conflicts.length;
  const owners = [...new Set(conflicts.map((c) => c.fromName))];
  return (
    <Popup
      open
      onClose={() => !busy && onCancel()}
      title={n === 1 ? `Move 1 member to ${toName}?` : `Move ${n} members to ${toName}?`}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>No, cancel</Button>
          {free ? <Button variant="secondary" onClick={onSkip} disabled={busy}>Only assign the other {free}</Button> : null}
          <Button onClick={onMove} loading={busy}>{free ? `Yes, assign all ${n + free}` : "Yes, move"}</Button>
        </>
      }
    >
      <p className="text-sm leading-6 text-muted">
        {n === 1 ? "This member is" : "These members are"} already with {owners.length === 1 ? <strong className="text-fg">{owners[0]}</strong> : "another dietitian"}. If you say yes, {owners.length === 1 ? owners[0] : "their current dietitian"} will no longer see them.
      </p>
      <ul className="mt-3 max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line">
        {conflicts.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
            <span className="min-w-0 truncate font-semibold text-fg">{nameOf(c)}</span>
            <span className="shrink-0 text-xs text-muted">with {c.fromName}</span>
          </li>
        ))}
      </ul>
      {already ? <p className="mt-3 text-xs text-muted">{already} already with {toName}, no change.</p> : null}
    </Popup>
  );
}

function Members({ initialQuery }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [search, setSearch] = useState(initialQuery);
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState(null);
    const [selected, setSelected] = useState(() => new Set());
  const [targetId, setTargetId] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [toast, setToast] = useState(null);
  // A bulk assignment waiting for the admin to say who moves, and one member's change waiting for a yes.
  const [review, setReview] = useState(null);
  const [change, setChange] = useState(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const params = new URLSearchParams({ filter, page: String(page) });
  if (search) params.set("q", search);
  const members = useApi(`/admin/members?${params}`);
  const dietitians = useApi("/admin/dietitians");
  // Unread chat messages per member, up to date the moment one writes.
  const { conversations } = useChatInbox();
  const unread = Object.fromEntries((conversations ?? []).filter((c) => c.kind === "client" && c.unread).map((c) => [c.key, c.unread]));
  const available = (dietitians.data?.dietitians ?? []).filter((d) => !d.disabled);

  const dietitianName = (id) => {
    const d = available.find((x) => x.id === id);
    return d?.name || d?.email || "the dietitian";
  };

  const assign = async (member, dietitianId) => {
    setSavingId(member.id);
    setToast(null);
    try {
      await api(`/admin/members/${encodeURIComponent(member.id)}/assignment`, { method: "PUT", body: { dietitianId: dietitianId || null, expectedDietitianId: member.dietitianId ?? null } });
      setToast({ tone: "good", text: dietitianId ? `${nameOf(member)} is now assigned to ${dietitianName(dietitianId)}.` : `${nameOf(member)} has no dietitian now.` });
    } catch (e) {
      setToast({ tone: "bad", text: messageOf(e) });
    } finally {
      setSavingId(null);
      setChange(null);
      members.reload();
      dietitians.reload();
    }
  };
  // Giving a first dietitian happens at once; taking one away or swapping asks first.
  const pickFor = (member, dietitianId) => {
    if ((member.dietitianId ?? "") === dietitianId) return;
    if (member.dietitianId) setChange({ member, dietitianId });
    else assign(member, dietitianId);
  };

  // While a new search or page loads, the rows already on screen stay there.
  const data = members.data ?? members.latest;
  const pageIds = data ? data.members.map((m) => m.id) : [];
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const toggleOne = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) {
        if (allOnPage) next.delete(id);
        else next.add(id);
      }
      return next;
    });

  const bulkAssign = async (dietitianId, memberIds, confirmed = {}) => {
    if (!dietitianId || !memberIds.length) return;
    setBulkBusy(true);
    setToast(null);
    try {
      const res = await api("/admin/assignments/bulk", { method: "POST", body: { dietitianId, memberIds, confirmed } });
      const kept = selected.size - memberIds.length;
      const parts = [
        res.moved ? `${res.moved} moved from another dietitian` : null,
        kept ? `${kept} stayed with their dietitian` : null,
        res.already ? `${res.already} already with them` : null,
        res.skipped ? `${res.skipped} no longer a member` : null,
      ];
      setToast({
        tone: "good",
        text: res.assigned ? `${res.assigned} ${res.assigned === 1 ? "member" : "members"} assigned to ${dietitianName(dietitianId)}` : `Nothing to change for ${dietitianName(dietitianId)}`,
        note: parts.filter(Boolean).join(" · "),
      });
      setReview(null);
      setSelected(new Set());
      setTargetId("");
    } catch (e) {
      // The server names who would be taken from another dietitian (again, if that changed meanwhile).
      if (e.code === "REASSIGN_NOT_CONFIRMED") {
        setReview({ ...e.details, dietitianId, memberIds });
      } else {
        setReview(null);
        setToast({ tone: "bad", text: messageOf(e) });
      }
    } finally {
      setBulkBusy(false);
      members.reload();
      dietitians.reload();
    }
  };
  /** The answer to the question: move them too, or assign only those who have no other dietitian. */
  const answer = (move) => {
    const others = new Map(review.conflicts.map((c) => [c.id, c.fromId]));
    const ids = move ? review.memberIds : review.memberIds.filter((id) => !others.has(id));
    bulkAssign(review.dietitianId, ids, move ? Object.fromEntries(others) : {});
  };
  const elsewhere = [...selected].filter((id) => !pageIds.includes(id)).length;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  // The client page opens only for a member who shares their profile and has a dietitian.
  const hrefOf = (m) => (m.sharing && m.dietitianId && m.acceptedAt ? `/clients/${encodeURIComponent(m.id)}` : null);
  // A click anywhere on a row opens the profile, or says why there is none to open yet.
  const openRow = (m) => {
    const href = hrefOf(m);
    if (href) return router.push(href);
    const why = !m.setupDone ? "They have not finished setting up their profile." : !m.sharing ? "They are not sharing their profile." : "Assign a dietitian first, then the profile opens.";
    setToast({ tone: "bad", text: `${nameOf(m)}'s profile cannot be opened yet`, note: why });
  };
  const columns = [
    {
      key: "select", className: "w-10",
      header: <input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={toggleAll} disabled={pageIds.length === 0} className="h-4 w-4 accent-brand" />,
      cell: (m) => (
        <label className="-m-3 inline-flex cursor-pointer p-3">
          <input type="checkbox" aria-label={`Select ${m.name || m.email}`} checked={selected.has(m.id)} onChange={() => toggleOne(m.id)} className="h-4 w-4 accent-brand" />
        </label>
      ),
    },
    {
      key: "member", header: "Member",
      cell: (m) => (
        <div className="flex items-center gap-3">
          <PersonCell name={m.name} email={m.email} image={m.image} href={hrefOf(m)} />
          {unread[m.id] ? (
            <Link href={`/messages?with=${encodeURIComponent(m.id)}`} className="shrink-0 rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold text-ink hover:bg-brand-dark">{unread[m.id] > 99 ? "99+" : unread[m.id]} new</Link>
          ) : null}
        </div>
      ),
    },
    {
      key: "goal", header: "Goal", nowrap: true,
      cell: (m) => (!m.setupDone ? <Badge tone="warn">Not set up</Badge> : m.sharing ? <span><span className="font-medium text-fg">{GOAL_LABEL[m.goal]}</span> <span className="ml-1 text-xs text-muted">{fmtKg(m.weightKg)} → {fmtKg(m.targetWeightKg)}</span></span> : <Badge tone="neutral">Not sharing</Badge>),
    },
    {
      key: "plan", header: "Diet plan, 7 days",
      cell: (m) => {
        const percent = adherencePercent(m.done7, m.planned7);
        return percent == null ? <span className="text-xs text-muted">No plan</span> : <MeterCell percent={percent} note={`${m.done7}/${m.planned7}`} tone={percent >= 70 ? "bg-good" : "bg-accent"} label="Diet plan followed" />;
      },
    },
    {
      key: "dietitian", header: "Dietitian",
      cell: (m) => (
        <AssignSelect label={`Dietitian for ${m.name || m.email}`} value={m.dietitianId ?? ""} disabled={savingId === m.id || !dietitians.data} onChange={(id) => pickFor(m, id)}>
          <option value="">{m.dietitianId ? "Remove dietitian" : "Assign dietitian"}</option>
          {available.map((d) => (
            <option key={d.id} value={d.id}>{d.name || d.email} ({d.clients})</option>
          ))}
          {/* keep showing a disabled dietitian who is still assigned */}
          {m.dietitianId && !available.some((d) => d.id === m.dietitianId) ? (
            <option value={m.dietitianId}>{m.dietitianName || m.dietitianEmail} (disabled)</option>
          ) : null}
        </AssignSelect>
      ),
    },
    {
      key: "open", header: "Open", hidden: true, align: "right",
      cell: (m) => (hrefOf(m) ? (
        <Link href={hrefOf(m)} aria-label={`Open ${m.name || m.email}`} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-brand/10 hover:text-brand"><Chevron /></Link>
      ) : null),
    },
  ];

  return (
    <>
      {members.error ? <div className="mb-4"><Alert action={<Button variant="secondary" size="sm" onClick={members.reload}>Retry</Button>}>{messageOf(members.error)}</Alert></div> : null}
      {!data && !members.error ? <PageSpinner /> : null}

      {data ? (
        <ListTable
          label="Members"
          title="Members"
          minWidth={820}
          rows={data.members}
          rowKey={(m) => m.id}
          columns={columns}
          selected={(m) => selected.has(m.id)}
          onOpen={openRow}
          busy={members.refreshing}
          search={{ value: query, onChange: setQuery, placeholder: "Search by name or email", label: "Search members" }}
          filters={{ options: FILTERS, value: filter, onChange: (id) => { setFilter(id); setPage(1); } }}
          noun="member"
          count={data.total}
          pagination={{ page, pages, onPage: setPage }}
          empty={{
            title: "No members found",
            text: search ? `Nobody matches “${search}”.` : filter === "unassigned" ? "Everyone has a dietitian." : "Try another filter.",
            action: search || filter !== "all" ? <Button variant="secondary" size="sm" onClick={() => { setQuery(""); setFilter("all"); setPage(1); }}>Show all members</Button> : null,
          }}
        />
      ) : null}

      {selected.size > 0 ? (
        <div className="sticky bottom-5 z-20 mx-auto mt-5 flex w-fit max-w-full flex-wrap items-center gap-3 rounded-2xl border border-brand/30 bg-card-2 px-4 py-3 shadow-2xl shadow-black/10">
          <span className="flex items-center gap-2 text-sm font-semibold text-fg">
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-bold tabular-nums text-ink">{selected.size}</span>
            selected
            {elsewhere ? <span className="font-normal text-muted">({elsewhere} not on this page)</span> : null}
          </span>
          <AssignSelect label="Dietitian to assign to" value={targetId} onChange={setTargetId} disabled={bulkBusy}>
            <option value="">Choose a dietitian</option>
            {available.map((d) => (
              <option key={d.id} value={d.id}>{d.name || d.email} ({d.clients} client{d.clients === 1 ? "" : "s"})</option>
            ))}
          </AssignSelect>
          <Button size="sm" onClick={() => bulkAssign(targetId, [...selected])} loading={bulkBusy} disabled={!targetId || selected.size > 100}>Assign</Button>
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())} disabled={bulkBusy}>Clear</Button>
          {selected.size > 100 ? <span className="text-xs text-amber-700">Up to 100 at a time.</span> : null}
        </div>
      ) : null}

      {review ? <ReassignConfirm review={review} toName={dietitianName(review.dietitianId)} busy={bulkBusy} onCancel={() => setReview(null)} onMove={() => answer(true)} onSkip={() => answer(false)} /> : null}
      <ConfirmDialog
        open={!!change}
        title={change?.dietitianId ? "Change dietitian?" : "Remove dietitian?"}
        message={change ? `${nameOf(change.member)} is with ${change.member.dietitianName || change.member.dietitianEmail} now. ${change.dietitianId ? `Move them to ${dietitianName(change.dietitianId)}?` : "They will have no dietitian."} ${change.member.dietitianName || "The current dietitian"} will no longer see them.` : ""}
        confirmLabel={change?.dietitianId ? "Move" : "Remove"}
        busy={!!savingId}
        onConfirm={() => assign(change.member, change.dietitianId)}
        onCancel={() => setChange(null)}
      />

      {toast ? <Toast key={`${toast.text}|${toast.note ?? ""}`} {...toast} onClose={() => setToast(null)} /> : null}
    </>
  );
}

export default function MembersPage() {
  // /members?q=… is where the top bar's search sends a member who has no client page yet.
  const q = (useSearchParams().get("q") ?? "").trim().slice(0, 60);
  return (
    <AdminOnly>
      <Members key={q} initialQuery={q} />
    </AdminOnly>
  );
}
