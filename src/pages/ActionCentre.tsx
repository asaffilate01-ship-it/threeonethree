import { useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Search,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useActionCentre } from "@/hooks/useOperationsWorkspace";
import { getActionUrgency } from "@/lib/operationsWorkspace";
import { cn } from "@/lib/utils";

export default function ActionCentre() {
  const {
    data: items = [],
    isLoading,
    error,
    refetch,
    isFetching,
    dataUpdatedAt,
  } = useActionCentre();
  const [source, setSource] = useState("All");
  const [search, setSearch] = useState("");
  const [windowFilter, chooseWindow] = useState("Open actions");
  const match = search.trim().toLowerCase();
  const filtered = items
    .filter((item) => {
      if (source !== "All" && item.source !== source) return false;
      if (
        ![item.title, item.context, item.status, item.source]
          .join(" ")
          .toLowerCase()
          .includes(match)
      )
        return false;
      const order = getActionUrgency(item.date).order;
      switch (windowFilter) {
        case "Overdue":
          return order === 0;
        case "Due within 7 days":
          return order === 1;
        case "Need a date":
          return !item.date;
        default:
          return true;
      }
    })
    .sort(
      (a, b) => getActionUrgency(a.date).order - getActionUrgency(b.date).order,
    );
  function clear() {
    chooseWindow("Open actions");
    setSource("All");
    setSearch("");
  }
  const overdue = items.filter(
    (item) => getActionUrgency(item.date).order === 0,
  ).length;
  const nextSeven = items.filter(
    (item) => getActionUrgency(item.date).order === 1,
  ).length;
  const unscheduled = items.filter((item) => !item.date).length;
  if (isLoading)
    return (
      <div
        role="status"
        className="min-h-[60vh] flex items-center justify-center text-sm text-muted-foreground"
      >
        Loading…
      </div>
    );
  if (error)
    return (
      <section role="alert" className="glass-card rounded-2xl p-6 space-y-3">
        <h1 className="text-xl">Actions unavailable</h1>
        <p>
          Check your connection and workspace access. Your filters are
          preserved.
        </p>
        <button
          className="min-h-11 px-5 rounded-xl bg-amber-300 text-slate-950"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          {isFetching ? "Retrying…" : "Retry"}
        </button>
      </section>
    );
  return (
    <div className="space-y-6 max-w-7xl">
      <section className="overview-start flex items-center flex-wrap justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Management action centre
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-1">
            What needs attention
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            One queue for staff work, client follow-ups, compliance deadlines
            and third-party dependencies.
          </p>
        </div>
        <div>
          <button
            className="min-h-11 rounded-xl px-4 bg-amber-300 text-slate-950 font-semibold"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching ? "Refreshing…" : "Refresh actions"}
          </button>
          {dataUpdatedAt > 0 && (
            <p className="text-xs mt-2">
              Updated {new Date(dataUpdatedAt).toLocaleTimeString("en-GB")}
            </p>
          )}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Open actions", value: items.length, icon: CalendarClock },
          { label: "Overdue", value: overdue, icon: AlertTriangle },
          { label: "Due within 7 days", value: nextSeven, icon: CalendarClock },
          { label: "Need a date", value: unscheduled, icon: CheckCircle2 },
        ].map(({ label, value, icon: Icon }) => (
          <button
            key={label}
            aria-pressed={label === windowFilter}
            onClick={() => chooseWindow(label)}
            className="glass-card text-left rounded-xl p-4 aria-pressed:ring-2 aria-pressed:ring-amber-300"
          >
            <Icon
              size={17}
              className={
                label === "Overdue" && value
                  ? "text-destructive"
                  : "text-primary"
              }
            />
            <div className="text-2xl font-bold mt-3">{value}</div>
            <div className="text-xs text-muted-foreground">{label}</div>
          </button>
        ))}
      </div>
      <div className="space-y-3 md:flex md:flex-wrap md:gap-3 md:space-y-0">
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border/50 bg-muted/20 px-3 md:flex-1 md:max-w-sm">
          <Search size={14} />
          <input
            aria-label="Search actions"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actions or dependencies"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
        <div className="native-scroll max-w-full flex gap-1 overflow-x-auto rounded-xl border border-border/50 bg-muted/20 p-1">
          {[
            "All",
            "Project",
            "Client",
            "Work",
            "CRM",
            "Compliance",
            "Third party",
            "Case",
            "Approval",
            "Evidence",
            "Back office",
          ].map((item) => (
            <button
              key={item}
              aria-pressed={source === item}
              onClick={() => setSource(item)}
              className={cn(
                "min-h-11 whitespace-nowrap rounded-lg px-3 text-xs",
                source === item
                  ? "bg-background shadow-sm"
                  : "text-muted-foreground",
              )}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap justify-between items-center gap-2">
        <p role="status" className="text-sm">
          {filtered.length} of {items.length} actions · {windowFilter} ·{" "}
          {source}
        </p>
        {(match || source !== "All" || windowFilter !== "Open actions") && (
          <button
            onClick={clear}
            className="min-h-11 px-3 text-sm rounded-xl border"
          >
            Clear filters
          </button>
        )}
      </div>
      {!filtered.length ? (
        <p className="glass-card rounded-xl p-6">
          {items.length
            ? "No matches. Try a different source or deadline."
            : "No open actions in this workspace."}
        </p>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {filtered.map((item) => {
              const due = getActionUrgency(item.date);
              return (
                <Link
                  key={`${item.source}-${item.id}`}
                  to={item.link}
                  className="glass-card block break-words rounded-2xl p-4 active:border-primary/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground">
                        {item.title}
                      </div>
                      <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {item.context}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-medium",
                        due.style,
                      )}
                    >
                      {due.label}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-[10px]">
                    <span className="rounded-md bg-primary/10 px-2 py-1 font-semibold text-primary">
                      {item.source}
                    </span>
                    <span className="capitalize text-muted-foreground">
                      {item.status.replace("_", " ")}
                    </span>
                    <span className="ml-auto capitalize text-muted-foreground">
                      {item.priority}
                    </span>
                  </div>
                </Link>
              );
            })}
            {!filtered.length && (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No actions match this view
              </div>
            )}
          </div>
          <div className="glass-card hidden rounded-xl overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/50">
                    {["Action", "Source", "Status", "When", "Priority", ""].map(
                      (heading, index) => (
                        <th
                          key={`${heading}-${index}`}
                          className="text-left text-xs uppercase tracking-wider text-muted-foreground px-4 py-3"
                        >
                          {heading}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => {
                    const due = getActionUrgency(item.date);
                    return (
                      <tr
                        key={`${item.source}-${item.id}`}
                        className="border-b border-border/30 last:border-0"
                      >
                        <td className="px-4 py-3">
                          <div className="text-sm font-medium">
                            {item.title}
                          </div>
                          <div className="text-xs text-muted-foreground max-w-xl truncate">
                            {item.context}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">{item.source}</td>
                        <td className="px-4 py-3 text-xs capitalize">
                          {item.status.replace("_", " ")}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "text-[10px] rounded-full px-2 py-1 font-medium whitespace-nowrap",
                              due.style,
                            )}
                          >
                            {due.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs capitalize">
                          {item.priority}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={item.link}
                            aria-label={"Open " + item.title}
                            className="inline-flex min-h-11 items-center text-sm text-primary hover:underline"
                          >
                            Open
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
