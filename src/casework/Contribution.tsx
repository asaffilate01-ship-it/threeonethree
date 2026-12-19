import { useState } from "react";
import type { BackOfficeItem } from "@/hooks/useLifecycle";
import type { Project } from "@/hooks/useProjectData";
import { ledger } from "./report";
export function Contribution({
  items,
  projects,
}: {
  items: BackOfficeItem[];
  projects: Project[];
}) {
  const [month, set] = useState(
    new Date()
      .toLocaleDateString("sv-SE", { timeZone: "Europe/London" })
      .slice(0, 7),
  );
  const rows = ledger(items, month);
  const names = new Map(projects.map((p) => [p.id, p.name]));
  return (
    <section className="glass-card p-4 rounded-xl space-y-3">
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="font-semibold">Monthly contribution</h2>
        <input
          type="month"
          aria-label="Reporting month"
          className="bg-background border rounded-md p-2"
          value={month}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Completed revenue and expense entries only, grouped by project, currency
        and accounting date. Recurrence does not generate transactions.
      </p>
      {!rows.length && <p>No completed entries for this period.</p>}
      {rows.map((r) => {
        const money = (n: number) =>
          r.currency +
          " " +
          (n / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 });
        return (
          <div
            key={r.id + r.currency}
            className="grid gap-2 sm:grid-cols-4 border-t py-3 text-sm"
          >
            <strong>{names.get(r.id) || "Restricted project"}</strong>
            <span>Revenue {money(r.income)}</span>
            <span>Costs {money(r.cost)}</span>
            <strong className={r.cost > r.income ? "text-destructive" : ""}>
              Net {money(r.income - r.cost)}
            </strong>
          </div>
        );
      })}
    </section>
  );
}
