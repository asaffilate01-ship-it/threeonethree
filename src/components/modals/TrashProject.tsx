import { useState } from "react";
import { Link } from "react-router-dom";
import { Trash2, RotateCcw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import type { Project } from "@/hooks/useProjectData";
import { rpc } from "@/casework/model";

export type DirectoryProject = Project & {
  trashed_at?: string | null;
  trash_was_active?: boolean | null;
};
export function TrashProject({ project: p }: { project: DirectoryProject }) {
  const restore = !!p.trashed_at;
  const [open, setOpen] = useState(false),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const cache = useQueryClient();
  const destination = p.trash_was_active ? "Active" : "Archived";
  const match = restore || code.trim() === p.code;
  async function apply() {
    if (busy || !match) return;
    setBusy(true);
    try {
      await rpc("compass_trash", {
        project_id: p.id,
        expected_version: p.updated_at,
        expected_code: p.code,
        restore,
      });
      toast.success(
        p.name + (restore ? " restored to " + destination : " moved to Trash"),
      );
      setOpen(false);
      await cache.invalidateQueries();
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setError(
        m.includes("MFA")
          ? "Verify administrator MFA in Access, then try again."
          : m.includes("changed")
            ? "Project changed. Refresh and check the code."
            : "Unable to update this project. Refresh and check your access.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="ghost"
        className={restore ? "" : "text-destructive"}
        onClick={() => {
          setCode("");
          setError("");
          setOpen(true);
        }}
      >
        {restore ? <RotateCcw size={16} /> : <Trash2 size={16} />}
        {restore ? "Restore" : "Delete"}
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <AlertDialogContent className="max-w-full sm:max-w-lg max-h-[90dvh] overflow-auto">
          <AlertDialogTitle className="break-words">
            {restore ? "Restore" : "Delete"} {p.name}?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-foreground/80">
            {restore
              ? "Return this project to " +
                destination +
                " with its existing permissions and linked records."
              : "Move this project to Trash. Its website, repository and subscriptions stay unchanged. Tasks, files and assets are kept for recovery. An administrator can restore it at any time."}
          </AlertDialogDescription>
          <p className="break-all text-sm">
            {p.code} · {p.territory} · {p.id}
          </p>
          {!restore && (
            <label className="grid gap-2 text-sm">
              Type the project code {p.code} to confirm
              <input
                className="rounded-lg border bg-background p-3"
                value={code}
                autoComplete="off"
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <Link className="underline text-sm" to="/files?view=Access">
            Verify administrator MFA
          </Link>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button
              variant={restore ? "default" : "destructive"}
              onClick={apply}
              disabled={busy || !match}
            >
              {busy
                ? "Saving…"
                : restore
                  ? "Restore to " + destination
                  : "Move to Trash"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function PurgeProject({ project: p }: { project: DirectoryProject }) {
  const [open, setOpen] = useState(false),
    [busy, wait] = useState(false),
    [typed, type] = useState(""),
    [error, fail] = useState(""),
    [blockers, report] = useState<string[] | null>(null);
  const cache = useQueryClient();
  const phrase = "DELETE " + p.code;
  const ready = !!blockers && !blockers.length && !error;
  async function check(commit = false) {
    if (busy || !p.trashed_at || (commit && (!ready || typed !== phrase)))
      return;
    wait(true);
    fail("");
    report(null);
    try {
      const result = (await rpc("compass_purge_empty", {
        project_id: p.id,
        expected_version: p.updated_at,
        confirmation: commit ? typed : null,
      })) as { deleted: boolean; blockers: string[] };
      if (result.deleted) {
        setOpen(false);
        toast.success("Empty project deleted. Audit history retained.");
        await cache.invalidateQueries();
      } else report(result.blockers);
    } catch (e) {
      fail(
        e instanceof Error && e.message.includes("MFA")
          ? "Verify administrator MFA before checking this project."
          : "Cannot verify this project. Refresh and try again.",
      );
    } finally {
      wait(false);
    }
  }
  if (!p.trashed_at) return null;
  return (
    <>
      <Button
        variant="outline"
        className="text-destructive"
        onClick={() => {
          type("");
          setOpen(true);
          check();
        }}
      >
        Delete permanently
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <AlertDialogContent className="max-h-[90dvh] overflow-auto">
          <AlertDialogTitle className="break-words">
            Permanently delete {p.name}?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-foreground/80">
            Only empty projects can be permanently deleted. This cannot be
            undone. The audit history is retained.
          </AlertDialogDescription>
          <p className="break-all text-sm">
            {p.code} · {p.territory} · {p.id}
          </p>
          {busy && <p role="status">Checking project…</p>}
          {error && (
            <p role="alert">
              {error}{" "}
              <Link className="underline" to="/files?view=Access">
                Open Access
              </Link>
            </p>
          )}
          {!!blockers?.length && (
            <div role="alert">
              <strong>
                Deletion blocked. This project still contains data.
              </strong>
              <ul className="list-disc pl-5">
                {blockers.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
              <p>Keep it in Trash or restore it to review.</p>
            </div>
          )}
          {ready && (
            <label className="grid gap-2">
              Type {phrase} to permanently delete this empty project
              <input
                autoComplete="off"
                className="rounded-lg border p-3 bg-background"
                value={typed}
                onChange={(e) => type(e.target.value)}
              />
            </label>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            {ready && (
              <Button
                variant="destructive"
                onClick={() => check(true)}
                disabled={busy || typed !== phrase}
              >
                Permanently delete project
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
