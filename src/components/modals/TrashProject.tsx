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
