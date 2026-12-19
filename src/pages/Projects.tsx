import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  LayoutGrid,
  List,
  Pencil,
  Search,
  Plus,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  useProjects,
  useLaunchReadiness,
  useMyProfile,
  useMyProjectMemberships,
  type Project,
} from "@/hooks/useProjectData";
import {
  comparisonName,
  useDirectoryAccess,
  useInventory,
} from "@/hooks/useDirectory";
import { Constants } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import EditProjectModal from "@/components/modals/EditProjectModal";
import CreateProjectModal from "@/components/modals/CreateProjectModal";
import StageBadge from "@/components/badges/StageBadge";
import ReadinessBar from "@/components/badges/ReadinessBar";

export default function Projects() {
  const { admin, editable } = useDirectoryAccess();
  const { data: rows = [], isLoading, isError, refetch } = useProjects(admin);
  const inventory = useInventory(admin);
  const sites = admin ? inventory.data : undefined;
  const owner = useMyProfile().data?.display_name;
  const memberships = useMyProjectMemberships().data;
  const progress = new Map(useLaunchReadiness().data?.map((r) => [r.id, r]));
  const [scope, view] = useState("Active"),
    [query, search] = useState(""),
    [stage, filter] = useState(""),
    [region, territory] = useState(""),
    [workspace, source] = useState(""),
    [grid, layout] = useState(false);
  const [edit, open] = useState<Project | null>(null),
    [pending, confirm] = useState<Project[]>([]),
    [busy, wait] = useState(false),
    [selected, choose] = useState<string[]>([]);
  const archived = scope === "Archived";
  const active = rows.filter((p) => p.is_active);
  const counts = new Map<string, number>();
  for (const p of active) {
    const key = comparisonName(p.name);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const groups: Record<string, Project[]> = {
    Active: active,
    ...(admin
      ? {
          Lovable: active.filter((p) => sites?.has(p.id)),
          "Similar names": active.filter(
            (p) => (counts.get(comparisonName(p.name)) || 0) > 1,
          ),
        }
      : {}),
    Mine: active.filter((p) => owner && p.owner === owner),
    Shared: active.filter(
      (p) =>
        memberships?.some((m) => m.project_id === p.id) &&
        (!owner || p.owner !== owner),
    ),
    ...(admin ? { Archived: rows.filter((p) => !p.is_active) } : {}),
  };
  const visible = (groups[scope] || []).filter((p) => {
    const site = sites?.get(p.id);
    return (
      (!stage || stage === p.stage) &&
      (!region || region === p.territory) &&
      (!workspace || site?.workspace === workspace) &&
      [p.name, p.code, p.industry, p.owner, site?.title, site?.workspace]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim())
    );
  });
  if (scope === "Similar names")
    visible.sort((a, b) =>
      comparisonName(a.name).localeCompare(comparisonName(b.name)),
    );
  const marked = visible.filter((p) => selected.includes(p.id));
  const cache = useQueryClient();
  const filters: [string, string, (v: string) => void, readonly string[]][] = [
    ["Stage", stage, filter, Constants.public.Enums.project_stage],
    ["Territory", region, territory, ["UK", "DE", "INT", "GROUP"]],
  ];
  if (admin)
    filters.push([
      "Workspace",
      workspace,
      source,
      Array.from(
        new Set(Array.from(sites?.values() || []).map((s) => s.workspace)),
      ),
    ]);
  const action = archived ? "Restore" : "Archive";
  async function apply() {
    if (!admin || !pending.length || busy) return;
    wait(true);
    try {
      const { data, error } = await supabase
        .from("projects")
        .update({ is_active: archived })
        .in(
          "id",
          pending.map((p) => p.id),
        )
        .eq("is_active", !archived)
        .select("id");
      if (error) throw error;
      if (data.length !== pending.length)
        toast.error(
          "Some projects changed or access expired. Check the refreshed list.",
        );
      else
        toast.success(
          data.length +
            " " +
            (data.length === 1 ? "project" : "projects") +
            (archived ? " restored" : " archived"),
        );
      choose([]);
      confirm([]);
    } catch {
      toast.error("Update failed. Check access and retry.");
    } finally {
      wait(false);
      for (const key of ["projects", "project", "files", "launch-readiness"])
        void cache.invalidateQueries({ queryKey: [key] });
    }
  }
  function reset() {
    search("");
    territory("");
    filter("");
    source("");
    choose([]);
  }
  if (isLoading) return <p role="status">Loading projects…</p>;
  if (isError)
    return <Button onClick={() => refetch()}>Retry loading projects</Button>;
  const control =
    "min-w-0 max-w-full rounded-lg border bg-background px-3 h-11 text-sm";
  return (
    <main className="space-y-4 max-w-7xl min-w-0">
      <header className="flex gap-2 flex-wrap justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">
            {active.length} active ·{" "}
            <Link className="underline text-primary" to="/files">
              Open project files
            </Link>
          </p>
        </div>
        {admin && (
          <CreateProjectModal
            trigger={
              <Button>
                <Plus size={16} />
                New project
              </Button>
            }
          />
        )}
      </header>
      <nav aria-label="Project groups" className="flex flex-wrap gap-1">
        {Object.entries(groups).map(([name, list]) => (
          <Button
            key={name}
            aria-pressed={name === scope}
            variant={name === scope ? "secondary" : "ghost"}
            onClick={() => {
              view(name);
              reset();
            }}
          >
            {name} <span className="text-xs tabular-nums">{list.length}</span>
          </Button>
        ))}
      </nav>
      {admin && inventory.isError && (
        <Button variant="outline" onClick={() => inventory.refetch()}>
          Retry loading Lovable sources
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <label className="flex items-center gap-2 min-w-0 w-full lg:w-auto lg:flex-1 rounded-lg border px-3 h-11">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search projects"
            placeholder="Name, code, owner or original title"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              choose([]);
            }}
            className="bg-transparent w-full min-w-0 text-sm"
          />
        </label>
        {filters.map(
          ([name, value, set, options]: [
            string,
            string,
            (v: string) => void,
            readonly string[],
          ]) => (
            <select
              className={control}
              key={name}
              value={value}
              aria-label={name}
              onChange={(e) => {
                set(e.target.value);
                choose([]);
              }}
            >
              <option value="">{name} · All</option>
              {options.map((v) => (
                <option key={v} value={v}>
                  {v.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          ),
        )}
      </div>
      <div className="flex flex-wrap gap-2 items-center text-sm">
        <span aria-live="polite">{visible.length} results</span>
        {admin && !!marked.length && (
          <Button variant="outline" onClick={() => confirm(marked)}>
            {action} {marked.length}
          </Button>
        )}
        {(query || stage || region || workspace || marked.length > 0) && (
          <Button variant="ghost" onClick={reset}>
            Clear
          </Button>
        )}
        <div className="flex ml-auto">
          {[false, true].map((v) => (
            <Button
              key={String(v)}
              size="icon"
              variant={grid === v ? "secondary" : "ghost"}
              aria-label={v ? "Grid" : "List"}
              aria-pressed={grid === v}
              onClick={() => layout(v)}
            >
              {v ? <LayoutGrid size={17} /> : <List size={17} />}
            </Button>
          ))}
        </div>
      </div>
      {scope === "Similar names" && (
        <p className="text-sm">
          Compare names and territories before archiving. Each record keeps its
          own tasks and history.
        </p>
      )}
      {!visible.length && (
        <p className="py-10 text-center text-muted-foreground">
          No projects in this view.
        </p>
      )}
      <div
        className={
          grid ? "grid gap-3 md:grid-cols-2 xl:grid-cols-3" : "space-y-2"
        }
      >
        {visible.map((p) => {
          const info = sites?.get(p.id),
            r = progress.get(p.id);
          return (
            <article
              key={p.id}
              className={
                "rounded-xl border bg-card p-4 flex gap-3 min-w-0 flex-col " +
                (grid ? "" : "xl:flex-row xl:items-center")
              }
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {admin && (
                  <label className="py-2 pr-1">
                    <input
                      className="size-4 accent-primary"
                      type="checkbox"
                      aria-label={"Select " + p.name + " " + p.code}
                      checked={selected.includes(p.id)}
                      onChange={(e) =>
                        choose(
                          e.target.checked
                            ? [...selected, p.id]
                            : selected.filter((id) => id !== p.id),
                        )
                      }
                    />
                  </label>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground break-words">
                    {p.code} · {p.territory} {info && " · " + info.workspace}
                  </p>
                  <Link
                    to={"/projects/" + p.id}
                    className="font-semibold break-words hover:underline"
                  >
                    {p.name}
                  </Link>
                  {info && info.title !== p.name && (
                    <p className="text-xs break-words text-muted-foreground">
                      Originally {info.title}
                    </p>
                  )}
                  {grid && (
                    <p className="line-clamp-3 break-words text-sm text-muted-foreground mt-2">
                      {p.short_description}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <StageBadge stage={p.stage} />
                {r?.total_items ? (
                  <ReadinessBar percent={Number(r.readiness_percent)} />
                ) : (
                  <span className="text-muted-foreground">No checklist</span>
                )}
                {p.owner && (
                  <span className="max-w-32 truncate">{p.owner}</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {editable(p.id) && (
                  <Button variant="outline" onClick={() => open(p)}>
                    <Pencil size={14} />
                    Edit
                  </Button>
                )}
                {!archived && (
                  <Button asChild variant="ghost">
                    <Link to={"/launch-control?project=" + p.id}>Brief</Link>
                  </Button>
                )}
                <Button asChild variant="ghost">
                  <Link to={"/files?project=" + p.id}>Files</Link>
                </Button>
                {admin && (
                  <Button variant="ghost" onClick={() => confirm([p])}>
                    {archived ? (
                      <ArchiveRestore size={14} />
                    ) : (
                      <Archive size={14} />
                    )}
                    {action}
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {edit && (
        <EditProjectModal
          project={edit}
          open
          onOpenChange={(v) => {
            if (!v) open(null);
          }}
        />
      )}
      <AlertDialog
        open={!!pending.length}
        onOpenChange={(v) => {
          if (!busy && !v) confirm([]);
        }}
      >
        <AlertDialogContent className="max-w-[94vw] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {action} {pending.length}{" "}
              {pending.length === 1 ? "project" : "projects"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {archived
                ? "Return to the active directory."
                : "Remove from the active directory. Files, tasks, staff permissions and Lovable sites stay unchanged. Restore from Archived."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-[40dvh] overflow-auto text-sm">
            {pending.map((p) => (
              <li className="break-words" key={p.id}>
                {p.name} · {p.code}
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button disabled={busy} onClick={apply}>
              {busy ? "Saving…" : action}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
