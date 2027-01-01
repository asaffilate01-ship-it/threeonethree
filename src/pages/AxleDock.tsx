import type { DirectoryProject } from "@/components/modals/TrashProject";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import {
  useProjects,
  useTasks,
  useLaunchReadiness,
} from "@/hooks/useProjectData";
import CreateProjectModal from "@/components/modals/CreateProjectModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  products,
  platform,
  candidates,
  namesFor,
  normalise,
  type Brand,
} from "@/data/axleDock";

const groups = [...new Set(products.map((b) => b.group))];

export default function AxleDock() {
  const directory = useProjects(true);
  const tasks = useTasks();
  const readiness = useLaunchReadiness();
  const [group, setGroup] = useState("All products");
  const [query, setQuery] = useState("");
  const projects: DirectoryProject[] = directory.data ?? [];
  const visible = products.filter(
    (b) =>
      (group === "All products" || b.group === group) &&
      [
        ...namesFor(b),
        b.focus,
        b.group,
        b.caption,
        ...candidates(b, projects).map((p) => p.name),
      ].some((value) => normalise(value).includes(normalise(query))),
  );

  function records(brand: Brand) {
    if (!directory.data || directory.isError) return null;
    const matches = candidates(brand, projects);
    if (!matches.length)
      return (
        <div className="space-y-2 text-sm">
          <p>No exact directory match</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              className="underline"
              to={"/projects?q=" + encodeURIComponent(brand.name)}
            >
              Check directory
            </Link>
            <CreateProjectModal
              defaults={{
                name: brand.name,
                code: normalise(brand.id).toUpperCase(),
                industry: "Automotive",
                short_description: brand.caption,
              }}
              trigger={
                <Button variant="secondary" size="sm">
                  Create project
                </Button>
              }
            />
          </div>
        </div>
      );
    return (
      <div className="space-y-2 text-sm">
        {matches.length > 1 && <p>Review {matches.length} separate records</p>}
        {matches.map((p) => {
          const active = p.is_active && !p.trashed_at;
          const inactiveGroup = p.trashed_at ? "Trash" : "Archived";
          const open = tasks.data?.filter(
            (t) => t.project_id === p.id && t.status !== "done",
          );
          const percent = readiness.data?.find(
            (r) => r.id === p.id,
          )?.readiness_percent;
          const alias = normalise(p.name) !== normalise(brand.name);
          return (
            <div
              key={p.id}
              className="rounded-lg border border-current/20 p-3 space-y-1"
            >
              {alias && (
                <p className="text-xs">Possible match · verify identity</p>
              )}
              <Link
                className="flex items-center justify-between gap-2 font-semibold underline underline-offset-4"
                to={
                  active
                    ? "/projects/" + p.id
                    : "/projects?group=" +
                      inactiveGroup +
                      "&q=" +
                      encodeURIComponent(p.name)
                }
              >
                {p.name}
                <ArrowUpRight size={16} />
              </Link>
              {active ? (
                <>
                  <p>
                    {p.owner || "Unassigned"} · {p.stage.replace(/_/g, " ")}
                  </p>
                  <p className="text-xs">
                    {open && !tasks.isError
                      ? open.length +
                        " open · " +
                        open.filter((t) => t.status === "blocked").length +
                        " blocked"
                      : "Tasks unavailable"}{" "}
                    ·{" "}
                    {percent == null || readiness.isError
                      ? "Readiness unavailable"
                      : percent + "% ready"}
                  </p>
                </>
              ) : (
                <p>Inactive · {inactiveGroup}</p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="max-w-7xl space-y-6">
      <header className="grid gap-6 rounded-2xl bg-slate-950 p-6 text-white md:grid-cols-2 md:items-center md:p-8">
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-300">
            Ardenswick Group / Automotive
          </p>
          <h1>
            <img
              className="w-64 max-w-full"
              src="/axledock-brand.svg"
              alt="AxleDock"
            />
          </h1>
          <p>
            {products.length} products across {groups.length} groups
          </p>
          <div className="flex flex-wrap gap-4 text-sm text-orange-300">
            {["axledock.com", "axledock.co.uk"].map((host) => (
              <a
                key={host}
                href={"https://" + host}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {host}
              </a>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <h2 className="font-semibold">Platform project</h2>
          {records(platform)}
        </div>
      </header>
      {directory.isError ? (
        <p role="alert">
          Could not load projects.{" "}
          <button className="underline" onClick={() => directory.refetch()}>
            Retry
          </button>
        </p>
      ) : (
        directory.isLoading && <p role="status">Loading project records…</p>
      )}
      <div className="flex flex-wrap gap-2">
        {["All products", ...groups].map((g) => (
          <Button
            key={g}
            aria-pressed={group === g}
            variant={group === g ? "default" : "outline"}
            onClick={() => setGroup(g)}
          >
            {g}
          </Button>
        ))}
        <Input
          type="search"
          className="md:ml-auto md:max-w-xs"
          value={query}
          aria-label="Search automotive products"
          placeholder="Search products or services"
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {!visible.length && (
        <p role="status">No products match this search and group.</p>
      )}
      {groups.map((g) => {
        const entries = visible.filter((b) => b.group === g);
        return (
          entries.length > 0 && (
            <section key={g} className="space-y-3">
              <h2 className="text-lg font-semibold">{g}</h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {entries.map((b) => (
                  <article
                    key={b.id}
                    className="flex flex-col gap-3 rounded-xl border bg-card p-5"
                  >
                    <p className="text-xs font-semibold text-primary">
                      {b.focus}
                    </p>
                    <h3 className="text-xl font-semibold">{b.name}</h3>
                    <p className="grow text-sm text-muted-foreground">
                      {b.id === "motoresq" && "MotoResQ powered by AxleDock. "}
                      {b.caption}
                    </p>
                    {records(b)}
                  </article>
                ))}
              </div>
            </section>
          )
        );
      })}
    </div>
  );
}
