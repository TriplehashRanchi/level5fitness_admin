"use client";

import { useMemo, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import AdminOnly from "@/components/admin-only";
import { ListTable } from "@/components/table";
import { Alert, Badge, Button, Field, Input, Modal, PageSpinner, Select, Switch, Textarea } from "@/components/ui";

const LANGS = [["en", "English"], ["ml", "Malayalam"], ["ta", "Tamil"], ["kn", "Kannada"], ["te", "Telugu"]];
const nice = (s) => s.replace(/_/g, " ");
const blankPortion = () => ({ id: "katori", unit: "katori", kcal: ["", ""], protein: ["", ""] });
const blank = () => ({ slug: "", category: "curry", region: "pan_south", diet: "veg", names: { en: "", ml: "", ta: "", kn: "", te: "", alt: "" }, portions: [blankPortion()], oilMatters: false, coconutMatters: false, notes: "", active: true });

const toForm = (f) => ({
  ...f,
  names: { en: "", ml: "", ta: "", kn: "", te: "", ...f.names, alt: (f.names.alt ?? []).join(", ") },
  portions: f.portions.map((p) => ({ ...p, kcal: [String(p.kcal[0]), String(p.kcal[1])], protein: [String(p.protein[0]), String(p.protein[1])] })),
  notes: f.notes ?? "",
});
const toBody = (f) => ({
  slug: f.slug, category: f.category, region: f.region, diet: f.diet,
  names: { ...Object.fromEntries(LANGS.map(([k]) => [k, f.names[k]])), alt: f.names.alt.split(",").map((a) => a.trim()).filter(Boolean) },
  portions: f.portions.map((p) => ({ id: p.id, unit: p.unit, kcal: p.kcal.map(Number), protein: p.protein.map(Number) })),
  oilMatters: f.oilMatters, coconutMatters: f.coconutMatters, notes: f.notes, active: f.active,
});

/**
 * The food library members pick from: dishes named in five languages, with calories and protein as a RANGE for
 * one household portion. The starter numbers are estimates from common tables, so a dietitian should review them.
 */
function Foods() {
  const { data, error, reload } = useApi("/admin/foods");
  const [query, setQuery] = useState("");
  const [show, setShow] = useState("all");
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const set = (patch) => setEditing((f) => ({ ...f, ...patch }));
  const setName = (k, v) => setEditing((f) => ({ ...f, names: { ...f.names, [k]: v } }));
  const setPortion = (i, patch) => setEditing((f) => ({ ...f, portions: f.portions.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.foods ?? []).filter((f) => (show === "all" || (show === "on" ? f.active : !f.active)) && (!q || JSON.stringify(f.names).toLowerCase().includes(q) || f.slug.includes(q)));
  }, [data, query, show]);
  const counts = useMemo(() => {
    const all = data?.foods ?? [];
    return { all: all.length, on: all.filter((f) => f.active).length, off: all.filter((f) => !f.active).length };
  }, [data]);

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await api(editing.id ? `/admin/foods/${editing.id}` : "/admin/foods", { method: editing.id ? "PUT" : "POST", body: toBody(editing) });
      setEditing(null);
      reload();
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: "name", header: "Food", sort: (f) => f.names.en, cell: (f) => <div><p className="font-medium text-fg">{f.names.en}</p><p className="max-w-xs truncate text-xs text-muted">{["ml", "ta", "kn", "te"].map((l) => f.names[l]).filter(Boolean).join(" · ")}</p></div> },
    { key: "category", header: "Kind", nowrap: true, sort: (f) => f.category, cell: (f) => <span className="capitalize text-fg-3">{nice(f.category)}</span> },
    { key: "diet", header: "Diet", nowrap: true, sort: (f) => f.diet, cell: (f) => <Badge tone={f.diet === "veg" ? "good" : f.diet === "egg" ? "warn" : "bad"}>{nice(f.diet)}</Badge> },
    { key: "range", header: "Per portion", nowrap: true, sort: (f) => f.portions[0].kcal[0], cell: (f) => <span className="tabular-nums text-fg-2">{f.portions[0].kcal[0]}–{f.portions[0].kcal[1]} kcal</span> },
    { key: "status", header: "Status", nowrap: true, cell: (f) => (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-2">
        <span className={`h-1.5 w-1.5 rounded-full ${f.active ? "bg-brand" : "bg-muted"}`} />
        {f.active ? "Offered" : "Hidden"}
      </span>
    ) },
  ];

  return (
    <>
      {error ? <div className="mb-4"><Alert action={<Button variant="secondary" size="sm" onClick={reload}>Retry</Button>}>{messageOf(error)}</Alert></div> : null}
      {!data && !error ? <PageSpinner /> : null}
      {data ? (
        <ListTable
          title="Food library" label="Foods" minWidth={700} rows={rows} rowKey={(f) => f.id} columns={columns} defaultSort="name" noun="food" total={data.foods.length}
          search={{ value: query, onChange: setQuery, placeholder: "Search in any language", label: "Search foods" }}
          filters={{ options: [{ id: "all", label: "All", count: counts.all }, { id: "on", label: "Offered", count: counts.on }, { id: "off", label: "Hidden", count: counts.off }], value: show, onChange: setShow, label: "Filter foods" }}
          onOpen={(f) => { setProblem(null); setEditing(toForm(f)); }}
          action={<Button size="sm" onClick={() => { setProblem(null); setEditing(blank()); }}><span aria-hidden="true" className="text-base leading-none">+</span> New food</Button>}
          empty={{ title: "No foods yet", text: "Add the first one." }}
        />
      ) : null}

      <Modal open={!!editing} onClose={() => setEditing(null)} wide title={editing?.id ? "Edit food" : "New food"} footer={<><Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button loading={busy} onClick={save}>Save food</Button></>}>
        {editing ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              {LANGS.map(([k, label]) => <Field key={k} label={k === "en" ? "Name" : label}><Input value={editing.names[k]} maxLength={80} onChange={(e) => setName(k, e.target.value)} /></Field>)}
            </div>
            <Field label="Other spellings" hint="idly, idli"><Input value={editing.names.alt} onChange={(e) => setName("alt", e.target.value)} /></Field>
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Short name"><Input value={editing.slug} onChange={(e) => set({ slug: e.target.value })} /></Field>
              <Field label="Kind"><Select value={editing.category} onChange={(e) => set({ category: e.target.value })}>{data.categories.map((c) => <option key={c} value={c}>{nice(c)}</option>)}</Select></Field>
              <Field label="Region"><Select value={editing.region} onChange={(e) => set({ region: e.target.value })}>{data.regions.map((c) => <option key={c} value={c}>{nice(c)}</option>)}</Select></Field>
              <Field label="Diet"><Select value={editing.diet} onChange={(e) => set({ diet: e.target.value })}>{data.diets.map((c) => <option key={c} value={c}>{nice(c)}</option>)}</Select></Field>
            </div>
            <div className="flex flex-wrap gap-6">
              <div className="flex items-center gap-3 text-sm text-fg-2"><Switch checked={editing.oilMatters} onChange={(v) => set({ oilMatters: v })} label="Oil changes the estimate" />Oil changes the estimate</div>
              <div className="flex items-center gap-3 text-sm text-fg-2"><Switch checked={editing.coconutMatters} onChange={(v) => set({ coconutMatters: v })} label="Coconut changes the estimate" />Coconut changes the estimate</div>
              <div className="flex items-center gap-3 text-sm text-fg-2"><Switch checked={editing.active} onChange={(v) => set({ active: v })} label="Offered to members" />Offered to members</div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-fg-2">Portions</h3>
              <div className="space-y-3">
                {editing.portions.map((p, i) => (
                  <div key={i} className="grid gap-3 rounded-2xl border border-line bg-card-2/60 p-4 sm:grid-cols-[1fr_1fr_repeat(4,80px)_auto] sm:items-end">
                    <Field label="Short name"><Input value={p.id} onChange={(e) => setPortion(i, { id: e.target.value })} /></Field>
                    <Field label="Size"><Select value={p.unit} onChange={(e) => setPortion(i, { unit: e.target.value })}>{data.units.map((u) => <option key={u} value={u}>{nice(u)}</option>)}</Select></Field>
                    <Field label="kcal low"><Input inputMode="numeric" value={p.kcal[0]} onChange={(e) => setPortion(i, { kcal: [e.target.value, p.kcal[1]] })} /></Field>
                    <Field label="kcal high"><Input inputMode="numeric" value={p.kcal[1]} onChange={(e) => setPortion(i, { kcal: [p.kcal[0], e.target.value] })} /></Field>
                    <Field label="protein low"><Input inputMode="decimal" value={p.protein[0]} onChange={(e) => setPortion(i, { protein: [e.target.value, p.protein[1]] })} /></Field>
                    <Field label="protein high"><Input inputMode="decimal" value={p.protein[1]} onChange={(e) => setPortion(i, { protein: [p.protein[0], e.target.value] })} /></Field>
                    <Button variant="secondary" size="sm" disabled={editing.portions.length <= 1} onClick={() => set({ portions: editing.portions.filter((_, j) => j !== i) })}>Remove</Button>
                  </div>
                ))}
              </div>
              <Button className="mt-3" variant="secondary" size="sm" disabled={editing.portions.length >= 6} onClick={() => set({ portions: [...editing.portions, { ...blankPortion(), id: `portion${editing.portions.length + 1}` }] })}>+ Add a portion</Button>
            </div>
            <Field label="Note"><Textarea value={editing.notes} maxLength={300} onChange={(e) => set({ notes: e.target.value })} /></Field>
            {problem ? <Alert>{problem}</Alert> : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}

export default function FoodsPage() {
  return (
    <AdminOnly>
      <Foods />
    </AdminOnly>
  );
}
