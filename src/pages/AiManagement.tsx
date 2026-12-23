import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Row = {
  id: string;
  name: string;
  code: string;
  territory: string;
  provider: string | null;
  enabled: boolean | null;
  spent: number;
  held: number;
};
type Status = {
  grant: number | null;
  expires: string | null;
  paused: boolean;
  available: number;
  committed: number;
  month: number;
  projects: Row[];
};
const usd = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    v / 100,
  );
async function status(stop = false) {
  const call = supabase.rpc.bind(supabase) as unknown as (
    fn: string,
    args: { p_stop: boolean },
  ) => Promise<{ data: Status | null; error: unknown }>;
  const result = await call("compass_ai_status", { p_stop: stop });
  if (result.error || !result.data) throw Error("Unavailable");
  return result.data;
}

export default function AiManagement() {
  const { session } = useAuth();
  const [filter, setFilter] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const q = useQuery({
    queryKey: ["ai-management", session?.user.id],
    queryFn: () => status(),
    refetchInterval: 30000,
    retry: false,
    gcTime: 0,
  });
  async function pause() {
    setPending(true);
    try {
      const result = await status(true);
      setNotice(
        result.paused
          ? "New Compass reservations stopped."
          : "Stop unconfirmed.",
      );
      await q.refetch();
    } catch {
      setNotice("Stop unconfirmed. Check the organisation limits immediately.");
    } finally {
      setPending(false);
    }
  }
  const s = q.isError ? undefined : q.data;
  const rows =
    s?.projects.filter((p) =>
      [p.name, p.code, p.territory, p.provider]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    ) ?? [];
  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">iTechLounge · OpenAI</p>
          <h1 className="text-2xl font-semibold">AI management</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            Refresh
          </Button>
          <Button
            variant="destructive"
            disabled={pending || s?.paused === true}
            onClick={pause}
          >
            Stop new requests
          </Button>
        </div>
      </header>
      <p className="text-sm text-muted-foreground">
        Compass reservations only. Direct API calls and in-flight work are
        outside the stop control.{" "}
        <a
          className="underline"
          href="https://platform.openai.com/settings/organization/billing/overview"
        >
          Check OpenAI billing
        </a>
      </p>
      <div role="status">{notice}</div>
      {!s ? (
        <p role="alert">
          {q.isError
            ? "Unable to verify spending. Check administrator access, MFA and database setup."
            : "Checking the spending ledger…"}
        </p>
      ) : (
        <>
          <div className="rounded-xl border bg-card p-4 space-y-3">
            <div className="flex flex-wrap justify-between gap-2">
              <strong>
                {!s.grant
                  ? "Blocked · No current grant recorded"
                  : s.paused
                    ? "Paused"
                    : !s.available
                      ? "Blocked · No allowance available"
                      : "Reservations open"}
              </strong>
              <span className="text-sm">
                Updated {new Date(q.dataUpdatedAt).toLocaleTimeString()}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {[
                ["Recorded grant", s.grant ? usd(s.grant) : "Unverified"],
                ["Grant committed", usd(s.committed)],
                ["UTC month committed", usd(s.month)],
                ["Available to reserve", usd(s.available)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-sm text-muted-foreground">{k}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-muted-foreground">
              Shared ceiling $200.00 · 5% held back. Commitments include
              unsettled requests.{" "}
              {s.expires &&
                "Grant ends " + new Date(s.expires).toLocaleString()}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">
              Active projects · {s.projects.filter((p) => p.provider).length} of{" "}
              {s.projects.length} mapped
            </h2>
            <Input
              className="sm:max-w-xs"
              aria-label="Filter projects"
              placeholder="Search project, code or territory"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <ul className="divide-y rounded-xl border bg-card">
            {rows.map((p) => (
              <li
                key={p.id}
                className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                <div className="min-w-0 break-words">
                  <strong>{p.name}</strong>
                  <p className="text-sm text-muted-foreground">
                    {p.code} · {p.territory}
                  </p>
                </div>
                <div className="text-sm">
                  {p.provider
                    ? p.enabled
                      ? "Enabled in register"
                      : "Disabled"
                    : "Awaiting mapping"}
                  <p className="break-all text-muted-foreground">
                    {p.provider}
                  </p>
                </div>
                <div className="text-sm tabular-nums lg:text-right">
                  Settled {usd(p.spent)} · Held {usd(p.held)}
                </div>
              </li>
            ))}
          </ul>
          {!rows.length && <p>No matching active projects.</p>}
        </>
      )}
    </section>
  );
}
