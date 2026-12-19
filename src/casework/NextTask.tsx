import { useState } from "react";
import { Entry, rpc } from "./model";
import { nextDay, readPlan, writePlan } from "./task";
export function NextTask({
  e,
  refresh,
}: {
  e: Entry;
  refresh: () => Promise<unknown>;
}) {
  const [busy, wait] = useState(false),
    [result, show] = useState("");
  const { plan, text } = readPlan(e.body);
  if (!e.due || plan.repeat === "None" || e.status !== "Done" || !e.id)
    return null;
  const due = nextDay(e.due, plan.repeat);
  async function create() {
    if (busy) return;
    wait(true);
    try {
      const n = await rpc("compass_pack", {
        items: [
          {
            project: e.project,
            section: "Work",
            kind: "Task",
            status: "To do",
            topic: "Repeat " + e.id + " " + due,
            title: e.title,
            assignee: e.assignee,
            due,
            body: writePlan(text, {
              ...plan,
              depends: "",
              waiting: "",
              minutes: 0,
            }),
            reference: "",
          },
        ],
      });
      show(n ? "Next task created" : "Next task already exists");
      await refresh();
    } catch {
      show("Refresh and check permissions before retrying.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button disabled={busy} onClick={create}>
        Schedule {due}
      </button>
      <span role="status">{result}</span>
    </>
  );
}
