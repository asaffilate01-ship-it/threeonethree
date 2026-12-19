import { z } from "zod";
const detail = z.object({
  waiting: z.string().max(200),
  minutes: z.number().int().min(0).max(1000000),
  priority: z.enum(["Normal", "High", "Critical"]),
  repeat: z.enum(["None", "Weekly", "Monthly"]),
  depends: z.string().max(80),
});
export type Plan = z.infer<typeof detail>;
export const empty: Plan = {
  waiting: "",
  minutes: 0,
  priority: "Normal",
  repeat: "None",
  depends: "",
};
const marker = "\n\n[Compass task] ";
export function readPlan(body: string) {
  const pos = body.lastIndexOf(marker);
  if (pos !== -1)
    try {
      const plan = detail.parse(JSON.parse(body.slice(pos + marker.length)));
      return { plan, text: body.slice(0, pos) };
    } catch {
      /* Preserve unrecognised user text. */
    }
  return { plan: empty, text: body };
}
export function writePlan(text: string, plan: Plan) {
  return JSON.stringify(plan) === JSON.stringify(empty)
    ? text
    : text + marker + JSON.stringify(detail.parse(plan));
}
export function nextDay(iso: string, repeat: Plan["repeat"]) {
  const date = new Date(iso + "T12:00:00Z");
  if (repeat === "Weekly") date.setUTCDate(date.getUTCDate() + 7);
  if (repeat === "Monthly") {
    const day = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + 1, 1);
    date.setUTCDate(
      Math.min(
        day,
        new Date(
          Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
        ).getUTCDate(),
      ),
    );
  }
  return date.toISOString().slice(0, 10);
}
