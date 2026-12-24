import {
  PurgeProject,
  TrashProject,
  type DirectoryProject,
} from "@/components/modals/TrashProject";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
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

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/useAuth";
import { rpc } from "@/casework/model";
import type { Register } from "@/casework/assetModel";

type Source = { area: string; name: string; notes: string; source: string; state: string; branch?: string };

function useSources(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["directory-sources", user?.id],
    enabled: enabled && !!user,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
    queryFn: async () => {
      const register = (await rpc("compass_assets", { op: "list", item: {} })) as Register;
      const byProject: Record<string, Source[]> = {};
      for (const row of register.items) {
        if (!row.project || row.state === "Archived" || !["App", "Domain", "Repository"].includes(row.area)) continue;
        (byProject[row.project] ??= []).push({
          area: row.area, name: row.name, state: row.state,
          notes: row.details.notes || "", source: row.details.source || "", branch: row.details.branch
        });
      }
      return byProject;
    },
  });
}

export default function Projects() {
  const { admin, editable } = useDirectoryAccess();
  const { data: rows = [], isLoading, isError, refetch } = useProjects(admin);
  const inventory = useInventory(admin);
  const sites = admin ? inventory.data : undefined;
  const owner = useMyProfile().data?.display_name;
  const memberships = useMyProjectMemberships().data;
  const progress = new Map(useLaunchReadiness().data?.map((r) => [r.id, r]));
  const [params, setParams] = useSearchParams();
  const scope = params.get("group") || "Active",
    query = params.get("q") || "",
    stage = params.get("stage") || "",
    region = params.get("region") || "",
    grid = params.get("layout") === "grid",
    order = params.get("sort") || "Name";
  const pageSize = 24;
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page" && key !== "layout") {
      next.delete("page");
      choose([]);
    }
    setParams(next, { replace: true });
  };
  const [edit, open] = useState<Project | null>(null),
    [pending, confirm] = useState<Project[]>([]),
    [busy, wait] = useState(false),
    [selected, choose] = useState<string[]>([]);
  const trash = admin && scope === "Trash";
  const archived = scope === "Archived" || trash;
  const active: DirectoryProject[] = rows.filter((p) => p.is_active);
  const [show, setShow] = useState(false);
  const enabled = admin && show && !archived;
  const sources = useSources(enabled);
  const index = enabled && sources.isSuccess && !sources.isPlaceholderData ? sources.data : undefined;
  const counts = new Map<string, number>();
  for (const p of active) {
    const key = comparisonName(p.name);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const groups: Record<string, DirectoryProject[]> = {
    Active: active,
    "Missing details": active.filter((p) => !p.short_description?.trim()),
    "No owner": active.filter((p) => !p.owner?.trim()),
    ...(admin
      ? {
          Imported: active.filter((p) => sites?.has(p.id)),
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
    ...(admin
      ? {
          Archived: rows.filter(
            (p: DirectoryProject) => !p.is_active && !p.trashed_at,
          ),
          Trash: rows.filter((p: DirectoryProject) => !!p.trashed_at),
        }
      : {}),
  };
  const visible = (
    Object.prototype.hasOwnProperty.call(groups, scope) ? groups[scope] : active
  ).filter((p) => {
    const site = sites?.get(p.id);
    return (
      (!stage || stage === p.stage) &&
      (!region || region === p.territory) &&
      [p.name, p.code, p.industry, p.owner, site?.title, p.short_description, ...(index?.[p.id] ?? []).flatMap(x => [x.name, x.notes, x.branch, x.source])]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim())
    );
  });
  if (scope === "Similar names")
    visible.sort((a, b) =>
      comparisonName(a.name).localeCompare(comparisonName(b.name)),
    );
  if (scope !== "Similar names") {
    if (order === "Last updated")
      visible.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    if (order === "Target date")
      visible.sort((a, b) =>
        (a.launch_target_date || "9999").localeCompare(
          b.launch_target_date || "9999",
        ),
      );
  }
  const marked = visible.filter((p) => selected.includes(p.id));
  const cache = useQueryClient();
  const filters: [string, string, (v: string) => void, readonly string[]][] = [
    [
      "Stage",
      stage,
      (v) => update("stage", v),
      Constants.public.Enums.project_stage,
    ],
    [
      "Territory",
      region,
      (v) => update("region", v),
      ["UK", "DE", "INT", "GROUP"],
    ],
  ];
  filters.push([
    "Sort",
    order,
    (v) => update("sort", v),
    ["Name", "Last updated", "Target date"],
  ]);
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const page = Math.min(
    pageCount,
    Math.max(1, parseInt(params.get("page") || "1", 10) || 1),
  );
  const subset = visible.slice((page - 1) * pageSize, page * pageSize);
  function turn(n: number) {
    update("page", String(n));
    document.getElementById("directory-results")?.focus();
  }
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
  function reset(name = scope) {
    setParams(
      { group: name, ...(grid ? { layout: "grid" } : {}) },
      { replace: true },
    );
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
            <Link className="underline text-primary" to="/files?view=Portfolio+board">Portfolio board</Link>{" · "}
            <Link className="underline text-primary" to="/files">
              Project files
            </Link>{" "}
            ·{" "}
            <Link className="underline text-primary" to="/files?view=My+work">
              My work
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
      {admin && !archived && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button variant="outline" aria-pressed={show} onClick={() => setShow(!show)}>
            {show ? "Hide project sources" : "Show project sources"}
          </Button>
          {enabled && sources.isLoading && <span role="status">Loading sources…</span>}
          {enabled && sources.isError && <Button variant="outline" onClick={() => sources.refetch()}>Retry sources</Button>}
          {index && <span className="text-muted-foreground">Search includes apps, domains and repositories. Drafts need review.</span>}
        </div>
      )}
      <nav
        aria-label="Project groups"
        className="flex flex-wrap gap-1 rounded-xl border bg-card p-2"
      >
        {Object.entries(groups).map(([name, list]) => (
          <Button
            key={name}
            aria-pressed={name === scope}
            variant={name === scope ? "default" : "ghost"}
            onClick={() => {
              reset(name);
            }}
          >
            {name} <span className="text-xs tabular-nums">{list.length}</span>
          </Button>
        ))}
      </nav>
      {admin && inventory.isError && (
        <Button variant="outline" onClick={() => inventory.refetch()}>
          Reload imported projects
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <label className="flex items-center gap-2 min-w-0 w-full lg:w-auto lg:flex-1 rounded-lg border px-3 h-11">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search projects"
            placeholder="Find by name, code, owner or description"
            value={query}
            onChange={(e) => {
              update("q", e.target.value);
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
              disabled={name === "Sort" && scope === "Similar names"}
              className={control}
              key={name}
              value={value}
              aria-label={name}
              onChange={(e) => {
                set(e.target.value);
                choose([]);
              }}
            >
              {name !== "Sort" && <option value="">{name} · All</option>}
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
        <span
          id="directory-results"
          tabIndex={-1}
          className="scroll-mt-24"
          aria-live="polite"
        >
          {visible.length ? (page - 1) * pageSize + 1 : 0}–
          {(page - 1) * pageSize + subset.length} of {visible.length} projects
        </span>
        {admin && !trash && subset.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => {
              const ids = subset.map((p) => p.id);
              choose(
                ids.every((id) => selected.includes(id))
                  ? selected.filter((id) => !ids.includes(id))
                  : Array.from(new Set([...selected, ...ids])),
              );
            }}
          >
            {subset.every((p) => selected.includes(p.id))
              ? "Deselect page"
              : "Select page"}
          </Button>
        )}
        {admin && !archived && marked.length === 2 && (
          <details className="w-full">
            <summary className="cursor-pointer font-medium text-primary">
              Compare selected records
            </summary>
            <div className="grid sm:grid-cols-2 gap-2 py-3">
              {marked.map((p) => (
                <section
                  key={p.id}
                  className="bg-card rounded-xl p-3 border min-w-0 break-words"
                >
                  <h2 className="font-semibold">
                    {p.name} · {p.code}
                  </h2>
                  <p>
                    {p.territory} · {p.stage} · {p.owner || "No owner"}
                  </p>
                  <p>{p.short_description || "Missing description"}</p>
                  <p>
                    Original title ·{" "}
                    {sites?.get(p.id)?.title || "No imported title"}
                  </p>
                  <Link
                    to={"/files?project=" + p.id}
                    className="text-primary underline"
                  >
                    Inspect project file
                  </Link>
                </section>
              ))}
            </div>
            <p>
              Check both histories. Archiving preserves separate records and
              does not transfer tasks or access.
            </p>
          </details>
        )}
        {admin && !archived && marked.length > 0 && (
          <Button asChild>
            <Link
              to="/files?view=Set+up"
              state={{ selected: marked.map((p) => p.id) }}
            >
              Set up tasks for {marked.length}
            </Link>
          </Button>
        )}
        {admin && !trash && !!marked.length && (
          <Button variant="outline" onClick={() => confirm(marked)}>
            {action} {marked.length}
          </Button>
        )}
        {(query ||
          stage ||
          region ||
          order !== "Name" ||
          marked.length > 0) && (
          <Button variant="ghost" onClick={() => reset()}>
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
              onClick={() => update("layout", v ? "grid" : "list")}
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
        {subset.map((p) => {
          const info = sites?.get(p.id),
            r = progress.get(p.id);
          return (
            <article
              key={p.id}
              className={
                "rounded-xl border hover:border-primary/50 focus-within:border-primary bg-card p-4 flex gap-3 min-w-0 flex-col " +
                (grid ? "" : "xl:flex-row xl:items-center")
              }
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {admin && !trash && (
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
                  <p className="text-xs text-muted-foreground break-words tabular-nums">
                    {p.code} · {p.territory}
                  </p>
                  {trash ? (
                    <div className="break-words">
                      <strong>{p.name}</strong>
                      <p>
                        Deleted{" "}
                        {new Date(p.trashed_at!).toLocaleDateString("en-GB")}
                      </p>
                    </div>
                  ) : (
                    <Link
                      to={"/projects/" + p.id}
                      className="font-semibold break-words hover:underline"
                    >
                      {p.name}
                    </Link>
                  )}
                  {info && info.title !== p.name && (
                    <p className="text-xs break-words text-muted-foreground">
                      Originally {info.title}
                    </p>
                  )}
                  {index && (
                    <details className="mt-2 text-sm break-words">
                      <summary className="cursor-pointer py-2 text-primary">
                        {index[p.id]?.length || 0} project sources
                      </summary>
                      {(index[p.id] ?? []).map((x, i) => (
                        <div key={i} className="border-t py-2">
                          <p className="text-xs text-muted-foreground">{x.area} · {x.state}</p>
                          <strong>{x.name}</strong>
                          {x.branch && <p>Default branch · {x.branch}</p>}
                          <p className="whitespace-pre-line">{x.notes}</p>
                          <p className="text-xs text-muted-foreground">{x.source}</p>
                        </div>
                      ))}
                      <Link className="underline" to={"/files?view=Assets&project=" + p.id}>Manage assets and permissions</Link>
                    </details>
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
                {p.launch_target_date && (
                  <span>
                    Target{" "}
                    {new Date(
                      p.launch_target_date + "T12:00:00Z",
                    ).toLocaleDateString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                  </span>
                )}
                {p.owner && (
                  <span className="max-w-32 truncate">{p.owner}</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {!trash && editable(p.id) && (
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
                {!trash && (
                  <Button asChild variant="ghost">
                    <Link to={"/files?project=" + p.id}>Files</Link>
                  </Button>
                )}
                {admin && <TrashProject project={p} />}
                {trash && <PurgeProject project={p} />}
                {admin && !trash && (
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
      {pageCount > 1 && (
        <nav
          className="flex justify-center items-center gap-3 text-sm"
          aria-label="Project pages"
        >
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => turn(page - 1)}
          >
            Previous
          </Button>
          <span>
            {page} / {pageCount}
          </span>
          <Button
            variant="outline"
            disabled={page >= pageCount}
            onClick={() => turn(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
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
                : "Remove from the active directory. Files, tasks, staff permissions and linked sites stay unchanged. Restore from Archived."}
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
