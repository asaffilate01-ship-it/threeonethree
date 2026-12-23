import { CompassBrand } from "@/components/CompassBrand";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, LogOut } from "lucide-react";
import { useOperationsPermission } from "@/hooks/useOperationsWorkspace";
import { Fragment } from "react";
import { useAuth } from "@/contexts/useAuth";
import { NAV_ITEMS, headings } from "./navigation";

export default function Sidebar({
  collapsed,
  setCollapsed,
}: {
  collapsed: boolean;
  setCollapsed: (value: boolean) => void;
}) {
  const location = useLocation();
  const admin = useOperationsPermission().data?.roles.includes("admin");

  const { signOut, user } = useAuth();

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 z-40 hidden h-screen border-r border-sidebar-border bg-sidebar lg:flex flex-col transition-all duration-300",
        collapsed ? "w-16" : "w-60",
      )}
    >
      {/* Logo */}
      <div className="flex min-h-16 items-center justify-between px-3 border-b border-sidebar-border">
        {!collapsed && (
          <div className="flex items-center gap-2 text-sm font-semibold leading-tight">
            <CompassBrand />
            Project Compass
          </div>
        )}
        <button
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          onClick={() => setCollapsed(!collapsed)}
          className="p-1 rounded-md text-sidebar-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.filter(
          (x) => admin || !["/files?view=Exceptions", "/ai-management"].includes(x.path),
        ).map(({ path, label, icon: Icon }) => {
          const isActive =
            path === "/"
              ? location.pathname === "/"
              : location.pathname.startsWith(path);
          return (
            <Fragment key={path}>
              {!collapsed && headings[path] && (
                <div className="px-3 pt-4 pb-1.5 uppercase tracking-widest text-[10px] font-semibold text-muted-foreground">
                  {headings[path]}
                </div>
              )}
              <Link
                title={label}
                aria-label={label}
                aria-current={isActive ? "page" : undefined}
                to={path}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:text-sidebar-accent-foreground hover:bg-sidebar-accent/50",
                )}
              >
                <Icon size={18} className={cn(isActive && "text-primary")} />
                {!collapsed && <span>{label}</span>}
              </Link>
            </Fragment>
          );
        })}
      </nav>

      {/* Footer */}
      {!collapsed && (
        <div className="p-4 border-t border-sidebar-border space-y-2">
          <div className="text-xs text-muted-foreground truncate">
            {user?.email}
          </div>
          <button
            onClick={signOut}
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      )}
    </aside>
  );
}
