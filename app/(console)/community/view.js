"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/use-api";
import { audienceSummary, joinLabel } from "@/lib/community";
import CommunityForm, { CommunityThumb } from "@/components/community-form";
import { ListTable } from "@/components/table";
import { Alert, Avatar, Badge, Button, PageSpinner } from "@/components/ui";

/** The hosts as a short row of overlapping pictures. */
function Hosts({ hosts }) {
  if (!hosts?.length) return <span className="text-muted">–</span>;
  return (
    <span className="flex items-center" title={hosts.map((h) => h.name).join(", ")}>
      {hosts.slice(0, 4).map((h, i) => (
        <span key={h.id} className={i ? "-ml-2 rounded-full ring-2 ring-ink" : "rounded-full ring-2 ring-ink"}><Avatar name={h.name} image={h.image} size={28} /></span>
      ))}
      {hosts.length > 4 ? <span className="ml-1.5 text-xs text-muted">+{hosts.length - 4}</span> : null}
    </span>
  );
}

/** A coloured dot and a word, as the list's quiet way of saying a state. */
function Dot({ tone, children }) {
  const color = { good: "bg-brand", sky: "bg-sky", warn: "bg-amber-500", off: "bg-fg/25" }[tone];
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${color}`} aria-hidden="true" />
      {children}
    </span>
  );
}
const JOIN_DOT = { open: "good", request: "sky", invite: "warn" };

export default function CommunityPage() {
  const { staff } = useAuth();
  const isAdmin = staff.role === "admin";
  const router = useRouter();
  // The admin sees every community (also switched-off ones); a dietitian the ones they host.
  const { data, error, reload } = useApi(isAdmin ? "/admin/cohorts" : "/dietitian/community");
  const { data: options } = useApi(isAdmin ? "/admin/cohorts/options" : null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [creating, setCreating] = useState(false);

  const names = useMemo(() => ({
    dietitians: Object.fromEntries((options?.dietitians ?? []).map((d) => [d.id, d.name || d.email])),
    plans: Object.fromEntries((options?.plans ?? []).map((p) => [p.id, p.name])),
  }), [options]);

  const all = useMemo(() => data?.cohorts ?? data?.groups ?? [], [data]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((c) =>
      (!q || c.name.toLowerCase().includes(q) || (c.description ?? "").toLowerCase().includes(q)) &&
      (filter === "all" || (filter === "requests" ? c.requests > 0 : filter === "off" ? !c.active : c.active))
    );
  }, [all, query, filter]);
  const waiting = all.filter((c) => c.requests > 0).length;

  const columns = [
    {
      key: "name", header: "Community", sort: (c) => c.name,
      cell: (c) => (
        <div className="flex min-w-0 max-w-64 items-center gap-3">
          <CommunityThumb community={c} size={32} />
          <div className="min-w-0">
            <p className="truncate font-semibold text-fg">{c.name}</p>
            {c.description ? <p className="truncate text-xs text-muted">{c.description}</p> : null}
          </div>
        </div>
      ),
    },
    { key: "join", header: "Who can join", nowrap: true, sort: (c) => c.joinMode, cell: (c) => <Dot tone={JOIN_DOT[c.joinMode]}>{joinLabel(c.joinMode)}</Dot> },
    { key: "audience", header: "Who sees it", cell: (c) => <p className="line-clamp-2 min-w-36 max-w-xs text-fg-3" title={audienceSummary(c.audience, names)}>{audienceSummary(c.audience, names)}</p> },
    {
      key: "members", header: "Members", nowrap: true, sort: (c) => c.members,
      cell: (c) => (
        <>
          <span className="tabular-nums">{c.members}{c.capacity ? <span className="text-muted"> / {c.capacity}</span> : null}</span>
          {c.requests ? <span className="mt-1 block"><Badge tone="warn">{c.requests} waiting</Badge></span> : null}
        </>
      ),
    },
    { key: "hosts", header: "Hosts", className: "hidden @4xl:table-cell", cell: (c) => <Hosts hosts={c.hosts} /> },
    { key: "groups", header: "Groups", className: "hidden @4xl:table-cell", nowrap: true, sort: (c) => c.groupCount, cell: (c) => <span className="tabular-nums">{c.groupCount}</span> },
    { key: "status", header: "Status", nowrap: true, sort: (c) => Number(c.active), cell: (c) => <Dot tone={c.active ? "good" : "off"}>{c.active ? "Active" : "Off"}</Dot> },
  ];

  return (
    <>
      {error ? <div className="mb-4"><Alert>{messageOf(error)}</Alert></div> : null}
      {!data && !error ? <PageSpinner /> : null}
      {data ? (
        <ListTable
          label="Communities"
          title="Community"
          action={isAdmin ? <Button size="sm" onClick={() => setCreating(true)}>+ New community</Button> : null}
          minWidth={640}
          rows={rows}
          rowKey={(c) => c.id}
          columns={columns}
          defaultSort="name"
          search={{ value: query, onChange: setQuery, placeholder: "Search communities" }}
          filters={{
            value: filter, onChange: setFilter, label: "Show",
            options: [
              { id: "all", label: "All", count: all.length },
              { id: "requests", label: "Requests", count: waiting },
              ...(isAdmin ? [{ id: "active", label: "Active" }, { id: "off", label: "Off" }] : []),
            ],
          }}
          noun="community"
          plural="communities"
          total={all.length}
          dim={(c) => !c.active}
          onOpen={(c) => router.push(`/community/${c.id}`)}
          empty={
            all.length === 0
              ? isAdmin
                ? { title: "No communities yet", text: "Make one, choose who sees it and who can join, and put dietitians in charge.", action: <Button onClick={() => setCreating(true)}>New community</Button> }
                : { title: "You host no community yet", text: "The admin puts dietitians in charge of communities. They appear here when you are a host." }
              : { title: "Nothing matches", text: "Try another search or filter." }
          }
        />
      ) : null}
      {isAdmin ? (
        <CommunityForm
          open={creating}
          community={null}
          onClose={() => setCreating(false)}
          onSaved={(c) => {
            setCreating(false);
            reload();
            router.push(`/community/${c.id}`);
          }}
        />
      ) : null}
    </>
  );
}
