"use client";

import { useEffect, useState } from "react";

import { Calculator, LockKeyhole, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { intlLocale, t } from "@/i18n";
import { http } from "@/lib/api";
import { ApiError, getToken } from "@/lib/api-fetch";
import { MOCK } from "@/lib/mock/enabled";

import {
  estimateCost,
  type GovernanceFilter,
  type GovernanceSnapshot,
  readSnapshot,
  retentionDays,
  usageHours,
} from "./_state/governance";

const number = new Intl.NumberFormat(intlLocale);
const money = new Intl.NumberFormat(intlLocale, {
  style: "currency",
  currency: "USD",
  currencyDisplay: "code",
  maximumFractionDigits: 6,
});
const timestamp = new Intl.DateTimeFormat(intlLocale, {
  dateStyle: "medium",
  timeStyle: "medium",
});

type State = { kind: "pending" } | { kind: "loaded"; data: GovernanceSnapshot } | { kind: "denied" | "unavailable" };
type SessionCounts = GovernanceSnapshot["retention"];
type Usage = GovernanceSnapshot["usage"];

function Ledger({ rows }: { rows: [string, string | number][] }) {
  return (
    <dl className="divide-y">
      {rows.map(([name, value]) => (
        <div key={name} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
          <dt className="text-foreground/80">{name}</dt>
          <dd className="font-medium tabular-nums">{typeof value === "number" ? number.format(value) : value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Retention({ data: r, days }: { data: SessionCounts; days: number }) {
  const bands = [
    { label: t("Under 7 Days"), n: r.under_7d },
    { label: t("7–29 Days"), n: r.from_7d },
    { label: t("30–89 Days"), n: r.from_30d },
    { label: t("90 Days or More"), n: r.from_90d },
    { label: t("Unknown Age"), n: r.unknown_age },
  ];
  return (
    <>
      <section>
        <h2 className="font-semibold text-lg">{t("Side-Question Sessions")}</h2>
        <p className="mt-1 text-muted-foreground">
          {t("Age is based on the latest recorded write. Running sessions appear in the age bands.")}
        </p>
        {r.sessions === 0 ? (
          <p className="my-5 rounded-lg border border-dashed p-4">
            {t("No side-question sessions are visible in this workspace.")}
          </p>
        ) : (
          <dl className="my-5 space-y-4">
            {bands.map(({ label, n }) => (
              <div key={label}>
                <dt className="float-start">{label}</dt>
                <dd className="text-end font-medium tabular-nums">
                  {number.format(n)}
                  <div aria-hidden="true" className="mt-1 h-2 clear-both overflow-hidden rounded-sm bg-muted">
                    <div
                      className="h-full bg-teal-700 dark:bg-teal-400"
                      style={{ width: `${(100 * n) / r.sessions}%` }}
                    />
                  </div>
                </dd>
              </div>
            ))}
          </dl>
        )}
        <Ledger
          rows={[
            [t("Total Sessions"), r.sessions],
            [t("Running Sessions"), r.running],
            [t("Requests"), r.requests],
            [t("Estimated Storage"), t("{count} Bytes", { count: number.format(r.stored_bytes) })],
          ]}
        />
        <p className="text-muted-foreground text-xs leading-relaxed">
          {t("Bytes cover session text and snapshots. Files, backups and database overhead are excluded.")}
        </p>
      </section>
      <section className="rounded-lg border bg-muted/25 p-5">
        <h2 className="font-semibold text-lg">{t("Sessions for Review")}</h2>
        <p className="my-3 font-semibold text-4xl text-teal-800 tabular-nums dark:text-teal-300">
          {number.format(r.review_count)}
        </p>
        <p>{t("At least {days} days old, excluding running sessions and those of unknown age.", { days })}</p>
        <h3 className="mt-5 border-t pt-4 font-medium">{t("Before Any Deletion")}</h3>
        <p className="mt-2">
          {t("Confirm evidence holds and unsaved activity separately. Age alone cannot authorise deletion.")}
        </p>
        <p className="mt-2">{t("Copies may remain in model records, transcripts, archives and backups.")}</p>
      </section>
    </>
  );
}

function CostEstimate({ usage }: { usage: Usage }) {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const estimate = estimateCost(usage, input, output);
  return (
    <section className="min-w-0 rounded-lg border bg-muted/25 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-lg">
        <Calculator className="size-5 shrink-0" aria-hidden="true" />
        {t("Cost Estimate")}
      </h2>
      <p className="mt-2" id="rates-note">
        {t("Enter USD per million tokens. These rates stay in this tab and are never saved.")}
      </p>
      <div className="my-4 grid gap-3 sm:grid-cols-2">
        <label htmlFor="input-rate" className="grid min-w-0 content-end gap-1.5 font-medium">
          {t("Input Rate")}
          <Input
            id="input-rate"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            autoComplete="off"
            aria-describedby="rates-note"
            value={input}
            onChange={(e) => setInput(e.currentTarget.value)}
          />
        </label>
        <label htmlFor="output-rate" className="grid min-w-0 content-end gap-1.5 font-medium">
          {t("Output Rate")}
          <Input
            id="output-rate"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            autoComplete="off"
            aria-describedby="rates-note"
            value={output}
            onChange={(e) => setOutput(e.currentTarget.value)}
          />
        </label>
      </div>
      <output aria-label={t("Estimated Total")} className="block border-t py-4 font-medium">
        {estimate === null ? (
          t("Enter both rates as zero or positive numbers.")
        ) : (
          <span className="text-2xl text-teal-800 tabular-nums dark:text-teal-300">
            {estimate > 0 && estimate < 0.000001 ? "< USD 0.000001" : money.format(estimate)}
          </span>
        )}
      </output>
      <p>
        {t(
          "The estimate uses one rate per direction across all models. Input includes cache tokens. Discounts, surcharges and other fees are excluded.",
        )}
      </p>
      <p className="mt-2 text-muted-foreground">{t("Use the provider invoice to verify actual costs.")}</p>
    </section>
  );
}

function Resources({ data: u }: { data: Usage }) {
  const timing = (average: number | null, n: number) =>
    average === null
      ? t("Unmeasured")
      : t("{ms} ms ({count} samples)", { ms: number.format(average), count: number.format(n) });
  return (
    <>
      <section>
        <h2 className="font-semibold text-lg">{t("Recorded Model Usage")}</h2>
        {u.calls === 0 ? (
          <p className="mt-4">{t("No calls were recorded in this window. Try a longer window.")}</p>
        ) : (
          <Ledger
            rows={[
              [t("Calls"), u.calls],
              [t("Errors"), u.errors],
              [t("Models"), u.models],
              [t("Input Tokens"), u.input_tokens],
              [t("Output Tokens"), u.output_tokens],
              [t("Cache Read Tokens"), u.cache_read],
              [t("Cache Write Tokens"), u.cache_write],
              [t("Average Duration"), timing(u.average_latency_ms, u.latency_samples)],
              [t("Average Time to First Output"), timing(u.average_ttft_ms, u.ttft_samples)],
            ]}
          />
        )}
        <p className="mt-3 text-muted-foreground">
          {t("First output may precede visible text. Queue time and rate-limit events are unavailable.")}
        </p>
      </section>
      {u.calls > 0 && <CostEstimate usage={u} />}
    </>
  );
}

export function Governance() {
  const [tab, setTab] = useState("retention");
  const [filter, setFilter] = useState<GovernanceFilter>({ days: 30, hours: 24 });
  const [state, setState] = useState<State>({ kind: "pending" });
  const refresh = (options: Partial<GovernanceFilter> = {}) => {
    setState({ kind: "pending" });
    setFilter((prev) => ({ ...prev, ...options }));
  };
  useEffect(() => {
    const controller = new AbortController();
    const token = getToken();
    let current = true;
    const expire = () => {
      if (getToken() !== token) {
        current = false;
        controller.abort();
        setState({ kind: "denied" });
      }
    };
    window.addEventListener("storage", expire);
    const timer = window.setTimeout(() => controller.abort(), 20000);
    const { days, hours } = filter;
    void http<unknown>(`/llm/governance?days=${days}&hours=${hours}`, { cache: "no-store", signal: controller.signal })
      .then((raw) => {
        if (current && !controller.signal.aborted && token === getToken())
          setState({ kind: "loaded", data: readSnapshot(raw, filter) });
      })
      .catch((error) => {
        if (current)
          setState({ kind: error instanceof ApiError && [401, 403].includes(error.status) ? "denied" : "unavailable" });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      current = false;
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("storage", expire);
    };
  }, [filter]);

  const isRetention = tab === "retention";
  const periods = isRetention ? retentionDays : usageHours;
  function periodLabel(n: number) {
    if (isRetention) return t("{count} Days", { count: n });
    return n === 1 ? t("1 Hour") : t("{count} Hours", { count: n });
  }
  const loaded = state.kind === "loaded" ? state.data : null;
  return (
    <div className="mx-auto max-w-5xl space-y-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-semibold text-2xl tracking-tight">{t("AI Governance")}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
            <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
            {MOCK ? t("Sample Data") : t("Read-Only Pilots")}
          </p>
        </div>
        <Button variant="outline" size="lg" type="button" disabled={state.kind === "pending"} onClick={() => refresh()}>
          <RefreshCw aria-hidden="true" />
          {t("Refresh")}
        </Button>
      </header>
      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <TabsList
          className="grid w-full grid-cols-2 group-data-horizontal/tabs:h-auto sm:w-fit"
          aria-label={t("AI Governance")}
        >
          <TabsTrigger value="retention" className="min-h-10 min-w-0 whitespace-normal px-2 sm:px-4">
            {t("Retention Review")}
          </TabsTrigger>
          <TabsTrigger value="usage" className="min-h-10 min-w-0 whitespace-normal px-2 sm:px-4">
            {t("Resource & Cost")}
          </TabsTrigger>
        </TabsList>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <label className="flex flex-wrap items-center gap-2 font-medium">
            {isRetention ? t("Minimum Age") : t("Usage Window")}
            <select
              className="h-10 rounded-md border bg-background px-3"
              value={isRetention ? filter.days : filter.hours}
              onChange={(e) => {
                const value = Number(e.currentTarget.value);
                refresh(
                  isRetention
                    ? { days: retentionDays.find((n) => n === value) ?? 30 }
                    : { hours: usageHours.find((n) => n === value) ?? 24 },
                );
              }}
            >
              {periods.map((n) => (
                <option key={n} value={n}>
                  {periodLabel(n)}
                </option>
              ))}
            </select>
          </label>
          <div role="status" className="text-muted-foreground text-xs">
            {state.kind === "pending" && t("Loading…")}
            {loaded && (
              <time dateTime={loaded.sampled_at}>
                {t("Updated {time}", { time: timestamp.format(new Date(loaded.sampled_at)) })}
              </time>
            )}
          </div>
        </div>
        {(state.kind === "denied" || state.kind === "unavailable") && (
          <p role="alert" className="rounded-md border p-4">
            {state.kind === "denied"
              ? t(
                  "Check your panel sign-in. Managed workspaces also require an Assurance Center administrator session.",
                )
              : t("The snapshot is unavailable. Check the server version and workspace, then refresh.")}
          </p>
        )}
        <TabsContent value="retention" className="grid min-w-0 items-start gap-6 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
          {loaded && <Retention days={loaded.days} data={loaded.retention} />}
        </TabsContent>
        <TabsContent value="usage" className="grid min-w-0 items-start gap-6 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
          {loaded && <Resources data={loaded.usage} />}
        </TabsContent>
      </Tabs>
      <p className="max-w-prose border-t pt-4 text-muted-foreground text-xs leading-relaxed">
        {t(
          "Managed workspaces exclude earlier unbound records. These totals cannot confirm what remains in other stores.",
        )}
      </p>
    </div>
  );
}
