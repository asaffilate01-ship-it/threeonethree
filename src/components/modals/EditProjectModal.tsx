import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Constants,
  type Tables,
  type TablesUpdate,
} from "@/integrations/supabase/types";

const panels = {
  Overview: {
    name: "Project name",
    code: "Code",
    short_description: "Description",
    stage: "Stage",
    territory: "Territory",
    launch_target_date: "Target launch",
    owner: "Owner label",
  },
  Business: {
    industry: "Industry",
    audience: "Audience",
    delivery_type: "Delivery type",
    revenue_model: "Revenue model",
    notes: "Project notes",
  },
  "Brand & social": {
    logo_url: "Logo URL",
    test_domain: "Test domain",
    whatsapp_number: "WhatsApp number",
    social_facebook: "Facebook",
    social_instagram: "Instagram",
    social_linkedin: "LinkedIn",
    social_youtube: "YouTube",
    social_tiktok: "TikTok",
    social_x: "X",
  },
};
const choices: Record<string, readonly string[]> = {
  stage: Constants.public.Enums.project_stage,
  territory: ["UK", "DE", "INT", "GROUP"],
  delivery_type: [
    "",
    "saas_only",
    "saas_and_app",
    "app_only",
    "app_with_landing",
  ],
};
type Project = Tables<"projects">;
export default function EditProjectModal({
  project,
  open,
  onOpenChange,
}: {
  project: Project;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [original] = useState(project);
  const [changes, set] = useState<Record<string, string>>({});
  const [busy, wait] = useState(false),
    [error, report] = useState("");
  const [panel, show] = useState("Overview");
  const cache = useQueryClient();
  const before = (key: string) => String(original[key as keyof Project] ?? "");
  const patch = Object.fromEntries(
    Object.entries(changes)
      .filter(([key, v]) => v.trim() !== before(key))
      .map(([key, v]) => [key, v.trim() || null]),
  ) as TablesUpdate<"projects">;
  const dirty = Object.keys(patch).length > 0;
  function close() {
    if (!busy && (!dirty || window.confirm("Discard unsaved project changes?")))
      onOpenChange(false);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !dirty) return;
    if (!(
      (changes.name ?? original.name).trim() &&
      (changes.code ?? original.code).trim()
    )) {
      show("Overview");
      report("Enter a name and code.");
      return;
    }
    wait(true);
    report("");
    try {
      const { error, data } = await supabase
        .from("projects")
        .update(patch)
        .eq("id", original.id)
        .eq("updated_at", original.updated_at)
        .select("id")
        .maybeSingle();
      if (error) {
        report(
          error.code === "23505"
            ? "That code is in use. Choose another."
            : error.message,
        );
        return;
      }
      if (!data) {
        report(
          "The record changed or access expired. Copy your changes and reopen the project.",
        );
        return;
      }
      toast.success("Project updated");
      onOpenChange(false);
    } catch {
      report("Could not save. Check your connection and retry.");
    } finally {
      wait(false);
      for (const key of [
        "projects",
        "project",
        "files",
        "launch-readiness",
        "tasks",
        "domains",
      ])
        void cache.invalidateQueries({ queryKey: [key] });
    }
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit project</DialogTitle>
          <DialogDescription>
            Changes apply in Compass only. Manage access in Project Files and
            the business brief in Lifecycle.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4 min-w-0" onSubmit={save}>
          <div className="flex gap-1 flex-wrap">
            {Object.keys(panels).map((tab) => (
              <Button
                type="button"
                key={tab}
                size="sm"
                variant={tab === panel ? "secondary" : "ghost"}
                aria-pressed={tab === panel}
                onClick={() => show(tab)}
              >
                {tab}
              </Button>
            ))}
          </div>
          <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
            {Object.entries(panels[panel as keyof typeof panels]).map(
              ([key, label]) => {
                const multi = ["notes", "short_description"].includes(key);
                const props = {
                  value: changes[key] ?? before(key),
                  onChange: (
                    e: React.ChangeEvent<
                      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
                    >,
                  ) => set({ ...changes, [key]: e.target.value }),
                };
                return (
                  <label
                    className={
                      "grid gap-1 text-sm min-w-0 " +
                      (multi ? "sm:col-span-2" : "")
                    }
                    key={key}
                  >
                    {label}
                    {choices[key] ? (
                      <select
                        {...props}
                        className="h-11 rounded-md border px-3 bg-background"
                      >
                        {choices[key].map((option) => (
                          <option key={option} value={option}>
                            {option.replaceAll("_", " ") || "Unspecified"}
                          </option>
                        ))}
                      </select>
                    ) : multi ? (
                      <Textarea rows={4} {...props} />
                    ) : (
                      <Input
                        className="h-11"
                        type={key === "launch_target_date" ? "date" : "text"}
                        {...props}
                      />
                    )}
                  </label>
                );
              },
            )}
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="sticky bottom-0 flex justify-end gap-2 py-2 bg-background">
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={!dirty || busy}>
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
