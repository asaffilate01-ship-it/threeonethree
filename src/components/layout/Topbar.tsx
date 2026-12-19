import { Search, Bell } from "lucide-react";
import { NAV_ITEMS } from "./navigation";
import { Link, useLocation, useNavigate } from "react-router-dom";
import CreateProjectModal from "@/components/modals/CreateProjectModal";
import CreateTaskModal from "@/components/modals/CreateTaskModal";
import {
  useActionCentre,
  useOperationsPermission,
} from "@/hooks/useOperationsWorkspace";
import { getActionUrgency } from "@/lib/operationsWorkspace";

export default function Topbar() {
  const location = useLocation();
  const { data: actions = [] } = useActionCentre();
  const attentionCount = actions.filter(
    (item) => getActionUrgency(item.date).order <= 1,
  ).length;
  const navigate = useNavigate();
  const { data: permission } = useOperationsPermission();
  const pageName =
    NAV_ITEMS.find((item) => item.path === location.pathname)?.label ??
    (location.pathname.startsWith("/projects/")
      ? "Project details"
      : "Overview");
  return (
    <header className="top-safe sticky top-0 z-30 flex min-h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-xl sm:px-5 lg:h-14 lg:px-6">
      <div className="lg:hidden">
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
          Project Compass
        </div>
        <div className="text-sm font-semibold text-foreground">{pageName}</div>
      </div>
      {/* Search */}
      <form
        role="search"
        className="hidden items-center gap-2 flex-1 max-w-md lg:flex rounded-lg bg-muted/50 px-3 border focus-within:ring-2 focus-within:ring-primary"
        onSubmit={(e) => {
          e.preventDefault();
          const q = String(
            new FormData(e.currentTarget).get("query") || "",
          ).trim();
          navigate(q ? "/projects?" + new URLSearchParams({ q }) : "/projects");
          e.currentTarget.reset();
        }}
      >
        <Search size={16} className="text-muted-foreground" />
        <input
          type="search"
          name="query"
          aria-label="Find a project"
          placeholder="Search projects…"
          className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none w-full"
        />
        <button type="submit" className="text-xs py-3 font-medium text-primary">
          Find
        </button>
      </form>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-2 lg:flex">
          <Link className="text-sm text-primary px-2" to="/files?view=My+work">
            My work
          </Link>
          <CreateTaskModal />
          {permission?.roles.includes("admin") &&
            location.pathname !== "/projects" && <CreateProjectModal />}
        </div>
        <Link
          to="/actions"
          aria-label={`${attentionCount} actions need attention`}
          className="relative flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:h-auto lg:w-auto lg:p-2"
        >
          <Bell size={18} />
          {attentionCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 flex items-center justify-center text-[9px] font-bold bg-destructive text-destructive-foreground rounded-full">
              {attentionCount > 99 ? "99+" : attentionCount}
            </span>
          )}
        </Link>
      </div>
    </header>
  );
}
