import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { Entry } from "./model";

export function Workday({
  next,
  count,
  project,
  open,
  filter,
}: {
  next: Entry;
  count: number;
  project: string;
  open: () => void;
  filter: () => void;
}) {
  return (
    <section className="workday" aria-label="Suggested next task">
      <div>
        <small>
          <CheckCircle2 size={16} /> Suggested next · {project}
        </small>
        <h2>{next.title}</h2>
        <p>
          {next.due ? "Due " + next.due : "No due date"} · {next.status} · Check
          evidence before submitting
        </p>
      </div>
      <div className="flex gap-2 flex-wrap">
        <button className="primary" onClick={open}>
          Open task <ArrowRight size={16} />
        </button>
        <button onClick={filter}>View shortlist ({count})</button>
      </div>
    </section>
  );
}
