import { useState } from "react";
import { BookOpen, FolderKanban, ListChecks, Bell, Menu } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

const links = [
  { label: "Projects", view: "Projects", icon: FolderKanban },
  { label: "Tasks", view: "My work", icon: ListChecks },
  { label: "Alerts", view: "Alerts", icon: Bell },
  { label: "Guide", view: "Handbook", icon: BookOpen },
];
export const groups = {
  Daily: ["My work", "Handbook", "Inbox", "Alerts", "Calendar", "Cases"],
  Portfolio: ["Projects", "All entries", "Exceptions", "History", "Registers"],
  Manage: ["Lifecycle", "Set up", "Tools", "Release review"],
  Settings: ["Access", "Site links", "Import", "Account"],
};
export function FileDock({
  tab,
  tabs,
  go,
  alerts,
}: {
  tab: string;
  tabs: string[];
  go: (view: string) => void;
  alerts: number;
}) {
  const [menu, setMenu] = useState(false);
  const [q, search] = useState("");
  const filtered = tabs.filter((t) =>
    t.toLowerCase().includes(q.toLowerCase().trim()),
  );
  function move(view: string) {
    setMenu(false);
    search("");
    go(view);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  return (
    <nav aria-label="Quick navigation" className="file-dock">
      {links.map(({ label, view, icon: Icon }) => (
        <button
          type="button"
          key={view}
          aria-label={"Open " + view}
          aria-current={tab === view ? "page" : undefined}
          onClick={() => move(view)}
        >
          <span className="relative">
            <Icon size={21} />
            {view === "Alerts" && alerts > 0 && (
              <b>{alerts > 99 ? "99+" : alerts}</b>
            )}
          </span>
          {label}
        </button>
      ))}
      <Dialog
        open={menu}
        onOpenChange={(v) => {
          setMenu(v);
          search("");
        }}
      >
        <DialogTrigger asChild>
          <button
            aria-label="More workspace views"
            aria-current={
              !links.some((x) => x.view === tab) ? "page" : undefined
            }
          >
            <Menu size={21} />
            More
          </button>
        </DialogTrigger>
        <DialogContent className="file-menu">
          <DialogTitle>All views</DialogTitle>
          <DialogDescription>Current view · {tab}</DialogDescription>
          <input
            className="bg-muted rounded-xl p-3 w-full"
            aria-label="Find a workspace view"
            placeholder="Find a view…"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {!filtered.length && <p>No matching views</p>}
          {Object.entries(groups).map(([group, items]) => {
            const views = items.filter((t) => filtered.includes(t));
            return (
              views.length > 0 && (
                <section key={group}>
                  <h3>{group}</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {views.map((t) => (
                      <button
                        key={t}
                        aria-current={tab === t ? "page" : undefined}
                        onClick={() => move(t)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </section>
              )
            );
          })}
        </DialogContent>
      </Dialog>
    </nav>
  );
}
