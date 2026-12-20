import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  Button,
  Icon,
  IconButton,
  Menu,
  Modal,
  Popover,
  type MenuItem,
} from "../../../src/index";
import { dateLabel, type TravelQuery } from "./direction-model";
import {
  Button as DSButton, DataTable, DateCell, EmptyState, EntityCell, IconButton as DSIconButton, KanbanBoard, KanbanCard,
  FilterMenu, ListPageTemplate, ListToolbar, Menu as DSMenu, PageHeader, SegmentedControl, TabBar, Tag,
} from "@paryatech/ui";
import {
  loadPipeline,
  queryAge,
  queryCategories,
  queryOwners,
  queryStages,
  queryStorageKey,
  type PipelineQuery,
  type QueryCategory,
  type QueryStage,
} from "./l-query-pipeline-model";
import "./query-pipeline.css";

type Props = {
  round4?: boolean;
  category: string;
  onCategory: (value: string) => void;
  inputId: string;
  onStart: (q: TravelQuery) => void;
  onLatest: () => void;
  onProposals: () => void;
};
const priorityOrder = { High: 0, Medium: 1, Low: 2 };
function QueryField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="pq-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function NewQuery({
  category,
  stage,
  onSave,
  onClose,
}: {
  category: QueryCategory;
  stage: QueryStage;
  onSave: (q: PipelineQuery) => void;
  onClose: () => void;
}) {
  const [type, setType] = useState(category),
    [title, setTitle] = useState(""),
    [client, setClient] = useState(""),
    [destination, setDestination] = useState("");
  const [start, setStart] = useState(new Date().toLocaleDateString("en-CA")),
    [nights, setNights] = useState(4),
    [travelers, setTravelers] = useState(2),
    [budget, setBudget] = useState(0);
  const [priority, setPriority] = useState<PipelineQuery["priority"]>("Medium"),
    [note, setNote] = useState("");
  const [children, setChildren] = useState("");
  const [rooms, setRooms] = useState(1);
  const formId = useId();
  return (
    <Modal
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
      title="Add query"
      description="Capture a request, then turn it into a proposal when you’re ready."
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            type="submit"
            form={formId}
            leadingIcon="plus"
          >
            Add query
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="pq-query-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() || !client.trim() || !destination.trim()) return;
          const now = new Date();
          onSave({
            id: `QRY-${now.getTime().toString().slice(-7)}`,
            title: title.trim(),
            client: client.trim(),
            initials: client
              .trim()
              .split(/\s+/)
              .map((v) => v[0])
              .slice(0, 2)
              .join(""),
            destination: destination.trim(),
            category: type,
            kind: type === "Ferry" ? "Trip" : type,
            start,
            nights:
              type === "Trip" || type === "Stay" || type === "Ferry"
                ? nights
                : 0,
            travelers:
              travelers + (children.trim() ? children.split(",").length : 0),
            party: {
              adults: travelers,
              childAges: children.trim()
                ? children.split(",").map((v) => Number(v.trim()))
                : [],
              rooms,
            },
            budget,
            priority,
            note: note.trim(),
            received: "Just now",
            createdAt: now.toISOString(),
            stage,
            pinned: false,
            owners: [],
            followUp: "",
            customerId: "New customer",
          });
        }}
      >
        <QueryField label="Query title">
          <input
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Rajasthan royal circuit · Dec"
          />
        </QueryField>
        <div className="pq-field-grid">
          <QueryField label="Customer">
            <input
              required
              maxLength={120}
              value={client}
              onChange={(e) => setClient(e.target.value)}
            />
          </QueryField>
          <QueryField label="Query type">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as QueryCategory)}
            >
              {queryCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </QueryField>
          <QueryField label="Destination or route">
            <input
              required
              maxLength={160}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </QueryField>
          <QueryField label="Travel date">
            <input
              required
              type="date"
              min={new Date().toLocaleDateString("en-CA")}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </QueryField>
          <QueryField label="Adults">
            <input
              required
              type="number"
              min={1}
              max={100}
              value={travelers}
              onChange={(e) => setTravelers(Number(e.target.value))}
            />
          </QueryField>
          <QueryField label="Child ages (comma separated)">
            <input
              value={children}
              onChange={(e) => setChildren(e.target.value)}
              placeholder="e.g. 8"
              pattern={String.raw`\s*(?:[2-9]|1[01])(?:\s*,\s*(?:[2-9]|1[01]))*\s*`}
            />
          </QueryField>
          <QueryField label="Rooms">
            <input
              type="number"
              min={1}
              max={100}
              value={rooms}
              onChange={(e) => setRooms(Number(e.target.value))}
              required
            />
          </QueryField>
          {["Trip", "Stay", "Ferry"].includes(type) ? (
            <QueryField label="Nights">
              <input
                required
                type="number"
                min={type === "Trip" ? 1 : 0}
                max={59}
                value={nights}
                onChange={(e) => setNights(Number(e.target.value))}
              />
            </QueryField>
          ) : null}
          <QueryField label="Budget (INR)">
            <input
              required
              type="number"
              min={0}
              max={99999999}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            />
          </QueryField>
          <QueryField label="Priority">
            <select
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as PipelineQuery["priority"])
              }
            >
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </QueryField>
        </div>
        <QueryField label="Requirements">
          <textarea
            rows={3}
            maxLength={5000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </QueryField>
      </form>
    </Modal>
  );
}

function QueryCard({
  q,
  onStart,
  onChange,
  onDrag,
}: {
  q: PipelineQuery;
  onStart: (q: PipelineQuery) => void;
  onChange: (
    id: string,
    patch: Partial<PipelineQuery>,
    message: string,
  ) => void;
  onDrag: (id: string) => void;
}) {
  const actions: MenuItem[] = [
    {
      id: "open",
      label: "Create proposal",
      icon: "file-plus",
      onSelect: () => onStart(q),
    },
    {
      id: "pin",
      label: q.pinned ? "Unpin query" : "Pin query",
      icon: "pin",
      onSelect: () =>
        onChange(
          q.id,
          { pinned: !q.pinned },
          `${q.id} ${q.pinned ? "unpinned" : "pinned"}`,
        ),
    },
    ...queryStages
      .filter((s) => s !== q.stage)
      .map((stage) => ({
        id: stage,
        label: `Move to ${stage}`,
        icon: "arrow-right" as const,
        onSelect: () =>
          onChange(
            q.id,
            { stage, ...(stage === "Unassigned" ? { owners: [] } : {}) },
            `${q.id} moved to ${stage}`,
          ),
      })),
  ];
  return (
    <article
      className="pq-card"
      aria-label={`${q.id}: ${q.title}`}
      draggable
      onDragStart={(e) => {
        onDrag(q.id);
        e.dataTransfer.setData("text/plain", q.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => onDrag("")}
    >
      <div className="pq-card-meta">
        <span className="pq-priority" data-priority={q.priority}>
          {q.priority}
        </span>
        <span className="pq-code">{q.id}</span>
        <Menu
          label={`Actions for ${q.id}`}
          trigger={
            <IconButton
              icon="grip"
              variant="ghost"
              aria-label={`Actions for ${q.id}`}
            />
          }
          items={actions}
        />
      </div>
      <button
        type="button"
        className="pq-card-title"
        aria-label={`Create proposal for ${q.client}`}
        title={q.title}
        onClick={() => onStart(q)}
      >
        {q.title}
      </button>
      <div className="pq-customer-row">
        {q.followUp ? <span className="pq-followup">{q.followUp}</span> : null}
        <span className="pq-customer" title={`${q.client} (${q.customerId})`}>
          {q.client}
          <small>({q.customerId})</small>
        </span>
      </div>
      <footer>
        <time
          dateTime={q.createdAt}
          title={new Date(q.createdAt).toLocaleString("en-IN")}
        >
          {queryAge(q.createdAt)}
        </time>
        <div className="pq-owners">
          {q.owners.map((owner) => (
            <span
              key={owner}
              title={queryOwners.find((p) => p.id === owner)?.name}
            >
              {owner}
            </span>
          ))}
          <Menu
            label={`Assign ${q.id}`}
            trigger={
              <IconButton
                icon={q.owners.length ? "user" : "user-plus"}
                variant="ghost"
                aria-label={`Assign ${q.id}`}
              />
            }
            items={[
              {
                id: "none",
                label: "Unassigned",
                onSelect: () =>
                  onChange(
                    q.id,
                    { owners: [], stage: "Unassigned" },
                    `${q.id} is unassigned`,
                  ),
              },
              ...queryOwners.map((owner) => ({
                id: owner.id,
                label: owner.name,
                onSelect: () =>
                  onChange(
                    q.id,
                    {
                      owners: [owner.id],
                      stage: q.stage === "Unassigned" ? "New" : q.stage,
                    },
                    `${q.id} assigned to ${owner.name}`,
                  ),
              })),
            ]}
          />
        </div>
      </footer>
    </article>
  );
}

export default function QueryPipeline({
  round4 = false,
  category,
  onCategory,
  inputId,
  onStart,
  onLatest,
  onProposals,
}: Props) {
  const [loaded] = useState(loadPipeline);
  const [rows, setRows] = useState(loaded.rows),
    [recovered, setRecovered] = useState(loaded.recovered),
    [saveError, setSaveError] = useState(false);
  const [search, setSearch] = useState(""),
    [priority, setPriority] = useState("All priorities"),
    [owner, setOwner] = useState("All owners"),
    [sort, setSort] = useState("Created"),
    [view, setView] = useState<"Board" | "List">("Board");
  const [adding, setAdding] = useState<QueryStage | null>(null),
    [message, setMessage] = useState(""),
    [drop, setDrop] = useState<string | null>(null);
  const dragged = useRef<string | null>(null),
    searchRef = useRef<HTMLInputElement>(null);
  const currentCategory = queryCategories.some((c) => c.id === category)
    ? (category as QueryCategory)
    : "Trip";
  useEffect(() => {
    if (recovered) return;
    try {
      localStorage.setItem(queryStorageKey, JSON.stringify(rows));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [rows, recovered]);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (
        (e.key === "/" &&
          !e.ctrlKey &&
          !e.metaKey &&
          !(
            e.target instanceof HTMLElement &&
            (e.target.closest(
              "input, textarea, select, [contenteditable=true]",
            ) ||
              e.target.closest('[role="dialog"]'))
          )) ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
      ) {
        e.preventDefault();
        (searchRef.current || document.querySelector<HTMLInputElement>('[aria-label="Query controls"] input[type="search"]'))?.focus();
      }
    };
    addEventListener("keydown", shortcut);
    return () => removeEventListener("keydown", shortcut);
  }, []);
  const change = (
    id: string,
    patch: Partial<PipelineQuery>,
    announcement: string,
  ) => {
    if (recovered) return;
    setRows((previous) =>
      previous.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    );
    setMessage(announcement);
  };
  const filtered = rows
    .filter(
      (q) =>
        q.category === currentCategory &&
        (priority === "All priorities" || q.priority === priority) &&
        (owner === "All owners" ||
          (owner === "Unassigned"
            ? !q.owners.length
            : q.owners.includes(owner))) &&
        `${q.title} ${q.client} ${q.destination} ${q.id} ${q.customerId}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Priority"
        ? priorityOrder[a.priority] - priorityOrder[b.priority] ||
          Date.parse(b.createdAt) - Date.parse(a.createdAt)
        : sort === "Travel date"
          ? a.start.localeCompare(b.start)
          : sort === "Oldest"
            ? Date.parse(a.createdAt) - Date.parse(b.createdAt)
            : Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  const filterCount =
    Number(priority !== "All priorities") + Number(owner !== "All owners");
  const reset = () => {
    setSearch("");
    setPriority("All priorities");
    setOwner("All owners");
  };
  const laneDrop = (lane: string, id: string) => {
    if (!rows.some((q) => q.id === id)) return;
    change(
      id,
      lane === "Pinned"
        ? { pinned: true }
        : {
            stage: lane as QueryStage,
            ...(lane === "Unassigned" ? { owners: [] } : {}),
          },
      `${id} ${lane === "Pinned" ? "pinned" : `moved to ${lane}`}`,
    );
    setDrop(null);
    dragged.current = null;
  };
  const card = (q: PipelineQuery, key = q.id) => (
    <QueryCard
      key={key}
      q={q}
      onStart={onStart}
      onChange={change}
      onDrag={(id) => {
        dragged.current = id;
        if (!id) setDrop(null);
      }}
    />
  );
  if (round4) {
    const pin = (id: string, pinned: boolean) => change(id, { pinned }, `${id} ${pinned ? "pinned" : "unpinned"}`);
    const refresh = () => {
      const next = loadPipeline();
      setRows(next.rows);
      setRecovered(next.recovered);
      setMessage("Loaded saved queries");
    };
    const empty = <EmptyState title="No matching queries" description="Try a different search or filter."
      action={<DSButton onClick={reset}>Clear filters</DSButton>} />;
    const move = (id: string, stage: QueryStage) => change(id, { stage, ...(stage === "Unassigned" ? { owners: [] } : {}) }, `${id} moved to ${stage}`);
    return <>
      <ListPageTemplate scroll="page" header={<PageHeader title="Queries" actions={<>
        <DSMenu trigger={<DSIconButton icon="more-vertical" label="Query actions" size="sm" />} items={[
          { id: "saved", label: "Saved proposals", icon: "file", onSelect: onProposals },
          { id: "refresh", label: "Refresh queries", icon: "refresh", onSelect: refresh },
        ]} />
        <DSButton variant="primary" size="sm" leadingIcon="plus" disabled={recovered} onClick={() => setAdding("Unassigned")}>Add query</DSButton>
      </>} />}
      banner={(recovered || saveError) && <div className="v4-next-step" role="alert">
        <span>{recovered ? "Saved queries could not be read. The saved copy is available to download." : "Query changes could not be saved."}</span>
        {recovered && <DSMenu trigger={<DSIconButton icon="more-vertical" label="Recovery actions" />} items={[
          { id: "download", label: "Download saved data", onSelect: () => {
            const raw = localStorage.getItem(queryStorageKey);
            if (!raw) return;
            const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
            const link = document.createElement("a"); link.href = url; link.download = "queries-recovery.json"; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          } },
          { id: "example", label: "Use example queries", onSelect: () => setRecovered(false) },
        ]} />}
      </div>}
      tabs={<TabBar aria-label="Query types" value={currentCategory} onValueChange={onCategory}
        items={queryCategories.map(({ id, label }) => ({ value: id, label, count: rows.filter((query) => query.category === id).length }))} />}
      toolbar={<ListToolbar aria-label="Query controls" search={{ value: search, onValueChange: setSearch, placeholder: "Search queries or customers", shortcut: "/" }}
        filters={<FilterMenu value={{ priority: priority === "All priorities" ? [] : [priority], owner: owner === "All owners" ? [] : [owner] }}
          onValueChange={(value) => { setPriority(value.priority?.[0] || "All priorities"); setOwner(value.owner?.[0] || "All owners"); }} groups={[
            { id: "priority", label: "Priority", selection: "single", options: ["High", "Medium", "Low"].map((value) => ({ value, label: value })) },
            { id: "owner", label: "Owner", selection: "single", options: [{ value: "Unassigned", label: "Unassigned" }, ...queryOwners.map(({ id, name }) => ({ value: id, label: name }))] },
          ]} />}
        sort={<DSMenu trigger={<DSButton size="md" leadingIcon="arrow-up-down">Sort: {sort}</DSButton>}
          items={["Created", "Oldest", "Priority", "Travel date"].map((value) => ({ id: value, label: value, onSelect: () => setSort(value) }))} />}
        actions={<SegmentedControl aria-label="Query view" size="toolbar" value={view} onValueChange={(value) => setView(value as "Board" | "List")}
          options={[{ value: "Board", label: "Board", icon: "board" }, { value: "List", label: "List", icon: "list" }]} />} />}
      table={view === "Board" ? <KanbanBoard className="v4-query-board" label="Query board" columns={queryStages.map((id) => ({ id, label: id }))}
        items={filtered} getId={(query) => query.id} getColumn={(query) => query.stage} getItemLabel={(query) => `${query.id}, ${query.title}`}
        onSelect={onStart} onMove={({ id, to }) => move(id, to as QueryStage)} onColumnAdd={(id) => setAdding(id as QueryStage)}
        pinnedIds={filtered.filter((query) => query.pinned).map(({ id }) => id)} onPinChange={pin} showPinnedAdd={false}
        readOnly={recovered} reorder={false} noun={{ one: "query", other: "queries" }} empty={empty}
        renderCard={(query) => <KanbanCard title={query.title} code={query.id} meta={query.client}
          priority={query.priority.toLowerCase() as "high" | "medium" | "low"}
          signals={query.followUp && <Tag size="sm">{query.followUp}</Tag>}
          updatedAt={query.createdAt} assignees={query.owners.map((id) => ({ name: queryOwners.find((owner) => owner.id === id)?.name ?? id }))}
          menuItems={recovered ? [] : [
            { id: "unassign", label: "Unassign", onSelect: () => move(query.id, "Unassigned") },
            ...queryOwners.map(({ id, name }) => ({ id, label: `Assign to ${name}`, onSelect: () => change(query.id, { owners: [id], stage: query.stage === "Unassigned" ? "New" : query.stage }, `${query.id} assigned to ${name}`) })),
          ]} openLabel={`Create proposal for ${query.client}`} />} />
      : <DataTable label="Queries" density="compact" rows={filtered} getRowId={(query) => query.id} onRowClick={onStart} empty={empty}
        columns={[
          { id: "query", header: "Query", cell: (query) => <EntityCell title={query.title} code={query.id} subtitle={query.client} /> },
          { id: "priority", header: "Priority", cell: (query) => query.priority },
          { id: "date", header: "Travel date", cell: (query) => <DateCell value={query.start} /> },
          { id: "owner", header: "Owner", cell: (query) => query.owners.map((id) => queryOwners.find((owner) => owner.id === id)?.name ?? id).join(", ") || "Unassigned" },
          { id: "stage", header: "Stage", cell: (query) => query.stage },
        ]} rowActions={(query) => [
          { id: "open", label: `Create proposal for ${query.client}`, onSelect: () => onStart(query) },
          { id: "pin", label: query.pinned ? "Unpin" : "Pin query", onSelect: () => pin(query.id, !query.pinned) },
          ...queryStages.filter((stage) => stage !== query.stage).map((stage) => ({ id: stage, label: `Move to ${stage}`, onSelect: () => move(query.id, stage) })),
        ]} />}
      />
      <span className="v4-announcement" role="status">{message}</span>
      {adding && <NewQuery category={currentCategory} stage={adding} onClose={() => setAdding(null)} onSave={(query) => {
        setRows((current) => [query, ...current]); onCategory(query.category); reset(); setAdding(null); setMessage(`${query.title} added`);
      }} />}
    </>;
  }
  return (
    <section className="pq-workspace" aria-label="Query pipeline">
      <header className="pq-page-heading">
        <h1>Queries</h1>
        <div>
          <IconButton
            icon="refresh"
            aria-label="Refresh queries"
            onClick={() => {
              const next = loadPipeline();
              setRows(next.rows);
              setRecovered(next.recovered);
              setMessage("Loaded the queries saved in this browser");
            }}
          />
          <Button
            variant="primary"
            size="sm"
            leadingIcon="plus"
            onClick={() => setAdding("Unassigned")}
            disabled={recovered}
          >
            Add query
          </Button>
        </div>
      </header>
      <nav className="pq-categories" aria-label="Query types">
        {queryCategories.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-current={currentCategory === c.id ? "page" : undefined}
            onClick={() => onCategory(c.id)}
          >
            <Icon name={c.icon} size="sm" />
            {c.label}
            <span>{rows.filter((q) => q.category === c.id).length}</span>
          </button>
        ))}
      </nav>
      <div className="pq-toolbar">
        <label className="pq-search">
          <Icon name="search" />
          <input
            id={inputId}
            ref={searchRef}
            aria-label="Search queries or customers"
            placeholder="Search queries or customers"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <kbd>/</kbd>
        </label>
        <Popover
          label="Query filters"
          trigger={
            <Button
              size="sm"
              leadingIcon="filter"
              className={filterCount ? "pq-filter-active" : ""}
            >
              Filters{filterCount ? ` (${filterCount})` : ""}
            </Button>
          }
        >
          <div className="pq-filter-content">
            <QueryField label="Priority filter">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              >
                {["All priorities", "High", "Medium", "Low"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </QueryField>
            <QueryField label="Owner filter">
              <select value={owner} onChange={(e) => setOwner(e.target.value)}>
                <option>All owners</option>
                <option>Unassigned</option>
                {queryOwners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </QueryField>
            <Button size="sm" onClick={reset}>
              Clear filters
            </Button>
          </div>
        </Popover>
        <Menu
          label="Sort queries"
          trigger={
            <Button size="sm" leadingIcon="arrow-up-down">
              Sort: {sort}
            </Button>
          }
          items={["Created", "Oldest", "Priority", "Travel date"].map((v) => ({
            id: v,
            label:
              v === "Created"
                ? "Created, newest first"
                : v === "Oldest"
                  ? "Created, oldest first"
                  : v,
            onSelect: () => setSort(v),
          }))}
        />
        <div className="pq-view-switch" role="group" aria-label="Query view">
          {(["Board", "List"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              <Icon name={v === "Board" ? "board" : "list"} size="sm" />
              {v}
            </button>
          ))}
        </div>
      </div>
      {recovered || saveError ? (
        <div className="pq-storage-warning" role="alert">
          {recovered ? (
            <>
              Saved queries could not be read. The saved copy has been kept.
              <Button
                size="sm"
                onClick={() => {
                  const raw = localStorage.getItem(queryStorageKey);
                  if (!raw) return;
                  const url = URL.createObjectURL(
                    new Blob([raw], { type: "application/json" }),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "queries-recovery.json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                Download saved data
              </Button>
              <Button size="sm" onClick={() => setRecovered(false)}>
                Use example queries
              </Button>
            </>
          ) : (
            "Query changes could not be saved. Free browser storage before leaving."
          )}
        </div>
      ) : null}
      {!filtered.length ? (
        <div className="pq-no-results">
          <Icon name="search" />
          <span>No matching queries</span>
          {search || filterCount ? (
            <Button size="sm" variant="ghost" onClick={reset}>
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}
      {view === "Board" ? (
        <div
          className="pq-board"
          role="region"
          aria-label="Query board"
          tabIndex={0}
        >
          {["Pinned", ...queryStages].map((lane) => {
            const items = filtered.filter((q) =>
              lane === "Pinned" ? q.pinned : q.stage === lane,
            );
            return (
              <section
                className={`pq-lane${lane === "Pinned" ? " pq-pinned" : ""}${lane === "Pinned" && !items.length ? " pq-pinned-empty" : ""}${drop === lane ? " pq-drop-target" : ""}`}
                aria-label={`${lane} queries`}
                key={lane}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setDrop(lane);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node))
                    setDrop(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  laneDrop(
                    lane,
                    e.dataTransfer.getData("text/plain") ||
                      dragged.current ||
                      "",
                  );
                }}
              >
                <header>
                  <h2>
                    {lane === "Pinned" ? (
                      <Icon name="pin" size="sm" />
                    ) : (
                      <span className="pq-stage-dot" data-stage={lane} />
                    )}
                    {lane}
                    <span>{items.length}</span>
                  </h2>
                  {lane !== "Pinned" ? (
                    <IconButton
                      icon="plus"
                      variant="ghost"
                      aria-label={`Add query to ${lane}`}
                      onClick={() => setAdding(lane as QueryStage)}
                      disabled={recovered}
                    />
                  ) : null}
                </header>
                <div className="pq-lane-cards">
                  {items.length ? (
                    items.map((q) => card(q, `${lane}-${q.id}`))
                  ) : (
                    <div className="pq-lane-empty">
                      <Icon name={lane === "Pinned" ? "pin" : "inbox"} />
                      <strong>
                        {lane === "Pinned"
                          ? "No pinned queries"
                          : "No queries here"}
                      </strong>
                      <p>
                        {lane === "Pinned"
                          ? "Pin an existing card to save it here"
                          : "Drag a query here or use its actions menu"}
                      </p>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <section
          className="pq-list"
          role="region"
          aria-label="Query list"
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                {[
                  "Query",
                  "Customer",
                  "Priority",
                  "Travel date",
                  "Owner",
                  "Stage",
                  "Actions",
                ].map((v) => (
                  <th key={v} scope="col">
                    {v}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((q) => (
                <tr key={q.id}>
                  <td>
                    <button
                      className="pq-list-title"
                      onClick={() => onStart(q)}
                    >
                      {q.title}
                    </button>
                    <small>{q.id}</small>
                  </td>
                  <td>
                    {q.client}
                    <small>{q.customerId}</small>
                  </td>
                  <td>
                    <span className="pq-priority" data-priority={q.priority}>
                      {q.priority}
                    </span>
                  </td>
                  <td>{dateLabel(q.start)}</td>
                  <td>{q.owners.join(", ") || "Unassigned"}</td>
                  <td>
                    <label>
                      <span className="pt-sr-only">Stage for {q.id}</span>
                      <select
                        value={q.stage}
                        onChange={(e) =>
                          change(
                            q.id,
                            {
                              stage: e.target.value as QueryStage,
                              ...(e.target.value === "Unassigned"
                                ? { owners: [] }
                                : {}),
                            },
                            `${q.id} moved to ${e.target.value}`,
                          )
                        }
                      >
                        {queryStages.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                  </td>
                  <td>
                    <IconButton
                      icon="pin"
                      variant="ghost"
                      aria-label={`${q.pinned ? "Unpin" : "Pin"} ${q.id}`}
                      aria-pressed={q.pinned}
                      onClick={() =>
                        change(
                          q.id,
                          { pinned: !q.pinned },
                          `${q.id} ${q.pinned ? "unpinned" : "pinned"}`,
                        )
                      }
                    />
                    <Button
                      size="sm"
                      onClick={() => onStart(q)}
                      aria-label={`Create proposal for ${q.client}`}
                    >
                      Create proposal
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <footer className="pq-footer">
        <span>Example queries · saved in this browser</span>
        <div>
          <button onClick={onLatest}>
            Continue latest draft
            <Icon name="arrow-right" size="sm" />
          </button>
          <button onClick={onProposals}>Saved proposals</button>
        </div>
      </footer>
      <span className="pt-sr-only" role="status">
        {message}
      </span>
      {adding ? (
        <NewQuery
          category={currentCategory}
          stage={adding}
          onClose={() => setAdding(null)}
          onSave={(q) => {
            setRows((previous) => [q, ...previous]);
            onCategory(q.category);
            reset();
            setAdding(null);
            setMessage(`${q.title} added to ${q.stage}`);
          }}
        />
      ) : null}
    </section>
  );
}
