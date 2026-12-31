// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { motion } from "motion/react";
import {
  ShieldCheck,
  TrendingUp,
  ClipboardCheck,
  FileText,
  Sparkles,
} from "lucide-react";
import { useStore, PRIMARY_BOT_ID } from "../lib/store";
import { COUNTRY_CHECKLISTS, COUNTRY_CODES, loadChecklists } from "../lib/checklists";
import { cn } from "../utils/cn";

const VERDICT_META = [
  { key: "GREEN", label: "GREEN · Strong", color: "#34c759", soft: "bg-[#34c759]/12 text-[#1d7a36] dark:text-[#30d158]" },
  { key: "AMBER", label: "AMBER · Review", color: "#ff9500", soft: "bg-[#ff9500]/12 text-[#b36200] dark:text-[#ffb340]" },
  { key: "RED", label: "RED · High Risk", color: "#ff3b30", soft: "bg-[#ff3b30]/12 text-[#c4271d] dark:text-[#ff6961]" },
] as const;

function FrostedTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl border border-black/8 bg-white/92 px-3 py-2 text-[12px] shadow-[0_8px_28px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:border-white/12 dark:bg-[#1c1c1e]/92">
      {label && <div className="mb-1 font-semibold text-label">{label}</div>}
      {payload.map((entry: any, i: number) => (
        <div key={`${entry.name}-${i}`} className="flex items-center gap-2 text-label2">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ background: entry.color || entry.payload?.color || "#0a84ff" }}
          />
          <span>{entry.name}:</span>
          <span className="font-semibold tabular-nums text-label">
            {entry.value}
            {entry.unit || ""}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function VisaAnalyticsChart({
  checksProp,
  organized,
  onSelectCountry,
  onJumpToChat,
  embedded = false,
}: {
  checksProp?: Record<string, Record<string, boolean>>;
  organized?: Record<string, { chats: any[]; docs: any[]; uploads: any[] }>;
  onSelectCountry?: (countryId: string) => void;
  onJumpToChat?: (botId: string, prompt?: string) => void;
  embedded?: boolean;
}) {
  const events = useStore((s) => s.events) ?? [];
  const threads = useStore((s) => s.threads) ?? {};
  const profiles = useStore((s) => s.settings.browserProfiles ?? []);
  const [storedChecks, setStoredChecks] = useState<Record<string, Record<string, boolean>>>({});

  useEffect(() => {
    if (!checksProp) {
      setStoredChecks(loadChecklists());
    }
  }, [checksProp]);

  const checks = checksProp ?? storedChecks;

  const stats = useMemo(() => {
    // 1. Real visa verdicts from chat evaluations + completed task events
    const verdictCounts = { GREEN: 0, AMBER: 0, RED: 0 };
    const seenEventTimes = new Set<number>();

    for (const msgs of Object.values(threads)) {
      for (const m of msgs ?? []) {
        if (m.role !== "assistant" || !m.content) continue;
        const match = m.content.match(/\b(GREEN|AMBER|RED)\b/);
        if (match && match[1] in verdictCounts) {
          verdictCounts[match[1] as "GREEN" | "AMBER" | "RED"] += 1;
          seenEventTimes.add(Math.floor(m.time / 5000));
        }
      }
    }

    for (const ev of events) {
      if (ev.kind === "complete" && ev.verdict && ev.verdict in verdictCounts) {
        if (!seenEventTimes.has(Math.floor(ev.time / 5000))) {
          verdictCounts[ev.verdict as "GREEN" | "AMBER" | "RED"] += 1;
        }
      }
    }

    const totalVerdicts = verdictCounts.GREEN + verdictCounts.AMBER + verdictCounts.RED;
    const successRate = totalVerdicts
      ? Math.round((verdictCounts.GREEN / totalVerdicts) * 100)
      : 0;

    const pieData = VERDICT_META.map((v) => ({
      name: v.label,
      shortName: v.key,
      value: verdictCounts[v.key],
      color: v.color,
    })).filter((d) => d.value > 0);

    // 2. Real application document checklist progress across all 8 operating countries
    let totalItems = 0;
    let totalDone = 0;
    const readinessData = Object.entries(COUNTRY_CHECKLISTS).map(([id, items]) => {
      const meta = COUNTRY_CODES[id];
      const profile = profiles.find((p) => p.id === id);
      const doneMap = checks[id] ?? {};
      const done = items.filter((it) => doneMap[it]).length;
      const total = items.length;
      const pct = total ? Math.round((done / total) * 100) : 0;
      totalItems += total;
      totalDone += done;

      const activity = organized?.[id]
        ? (organized[id].chats?.length ?? 0) + (organized[id].docs?.length ?? 0)
        : 0;

      return {
        id,
        code: meta?.code || id.toUpperCase(),
        name: profile?.name || meta?.name || id.toUpperCase(),
        bn: meta?.bn || "",
        flag: profile?.flag || meta?.flag || "",
        color: profile?.color || meta?.color || "#0a84ff",
        done,
        total,
        pct,
        activity,
      };
    });

    const overallReadiness = totalItems ? Math.round((totalDone / totalItems) * 100) : 0;
    const totalActivityDocs = organized
      ? Object.values(organized).reduce(
          (acc, bucket) => acc + (bucket.docs?.length ?? 0) + (bucket.uploads?.length ?? 0),
          0,
        )
      : 0;

    return {
      verdictCounts,
      totalVerdicts,
      successRate,
      pieData,
      readinessData,
      totalItems,
      totalDone,
      overallReadiness,
      totalActivityDocs,
    };
  }, [events, threads, profiles, checks, organized]);

  const cardClass = embedded
    ? "lg-panel rounded-[22px] p-4"
    : "rounded-[22px] border border-sep/45 bg-[var(--surface)]/65 p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)] backdrop-blur-xl";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4"
    >
      {/* Top KPI summary row */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          {
            label: "Visa Evaluations",
            value: stats.totalVerdicts,
            sub: stats.totalVerdicts ? `${stats.verdictCounts.GREEN} strong cases` : "Run assessment",
            icon: ShieldCheck,
            color: "#0a84ff",
          },
          {
            label: "Strong Approval Rate",
            value: stats.totalVerdicts ? `${stats.successRate}%` : "—",
            sub: stats.totalVerdicts ? "GREEN verdict share" : "No verdicts yet",
            icon: TrendingUp,
            color: "#34c759",
          },
          {
            label: "Docs Readiness",
            value: `${stats.overallReadiness}%`,
            sub: `${stats.totalDone}/${stats.totalItems} checked`,
            icon: ClipboardCheck,
            color: "#5e5ce6",
          },
          {
            label: "Active Countries",
            value: `${stats.readinessData.filter((r) => r.done > 0 || r.activity > 0).length}/8`,
            sub: `${stats.totalActivityDocs} saved files`,
            icon: FileText,
            color: "#ff9500",
          },
        ].map((kpi) => (
          <div key={kpi.label} className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold text-label2">{kpi.label}</span>
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                style={{ background: kpi.color }}
              >
                <kpi.icon size={13.5} />
              </span>
            </div>
            <div className="font-display mt-2 text-[22px] font-extrabold tracking-tight tabular-nums text-label">
              {kpi.value}
            </div>
            <div className="mt-0.5 truncate text-[10.5px] text-label3">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Main charts grid */}
      <div className="grid gap-3.5 lg:grid-cols-5">
        {/* Donut: Visa Success / Verdict Breakdown */}
        <section className={cn(cardClass, "lg:col-span-2 flex flex-col")}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-[14.5px] font-bold text-label">
                Visa Success Breakdown
              </h3>
              <p className="text-[11px] text-label2">
                Parsed from real case assessments
              </p>
            </div>
          </div>

          {stats.totalVerdicts === 0 ? (
            <div className="flex min-h-[210px] flex-1 flex-col items-center justify-center text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#34c759]/12 text-[#34c759]">
                <TrendingUp size={20} />
              </span>
              <div className="mt-2.5 text-[13px] font-semibold text-label">
                এখনো কোনো ভিসা অ্যাসেসমেন্ট নেই
              </div>
              <p className="mt-1 max-w-[230px] text-[11.5px] text-label2">
                চ্যাটে কোনো প্রোফাইল বা ডকুমেন্ট যাচাই করলে GREEN/AMBER/RED সাকসেস রেট এখানে লাইভ দেখাবে।
              </p>
              {onJumpToChat && (
                <button
                  type="button"
                  onClick={() =>
                    onJumpToChat(
                      PRIMARY_BOT_ID,
                      "আমার ওয়ার্ক ভিসার যোগ্যতা ও GREEN/AMBER/RED ঝুঁকি অ্যাসেসমেন্ট শুরু করো।",
                    )
                  }
                  className="press mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0a84ff] px-3.5 text-[11.5px] font-semibold text-white shadow-sm"
                >
                  <Sparkles size={12} /> Start Assessment
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-3">
              <div className="relative h-[196px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={3}
                      cornerRadius={6}
                      stroke="none"
                    >
                      {stats.pieData.map((entry) => (
                        <Cell key={entry.shortName} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<FrostedTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-[22px] font-extrabold tabular-nums text-label">
                    {stats.successRate}%
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-label2">
                    GREEN Rate
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {VERDICT_META.map((v) => (
                  <div key={v.key} className={cn("rounded-xl px-2 py-2 text-center", v.soft)}>
                    <div className="text-[16px] font-bold tabular-nums">
                      {stats.verdictCounts[v.key]}
                    </div>
                    <div className="text-[9.5px] font-bold tracking-wider">{v.key}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Bar Chart: Document Readiness Across 8 Operating Countries */}
        <section className={cn(cardClass, "lg:col-span-3 flex flex-col")}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-[14.5px] font-bold text-label">
                Application Document Readiness
              </h3>
              <p className="text-[11px] text-label2">
                Live checklist completion (%) across all 8 VisaHOBe countries
              </p>
            </div>
            <span className="rounded-full bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#1a56db] dark:bg-[#1a73e8]/22 dark:text-[#8ab4f8]">
              {stats.overallReadiness}% overall
            </span>
          </div>

          <div className="h-[224px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.readinessData}
                margin={{ top: 8, right: 6, left: -16, bottom: 2 }}
                onClick={(state: any) => {
                  const payload = state?.activePayload?.[0]?.payload;
                  if (payload?.id && onSelectCountry) onSelectCountry(payload.id);
                }}
              >
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.14} vertical={false} />
                <XAxis
                  dataKey="code"
                  tick={{ fontSize: 11, fontWeight: 600, fill: "var(--label2)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 10.5, fill: "var(--label3)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(10, 132, 255, 0.06)", radius: 10 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="rounded-2xl border border-black/8 bg-white/95 px-3 py-2 text-[12px] shadow-[0_8px_28px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:border-white/12 dark:bg-[#1c1c1e]/95">
                        <div className="flex items-center gap-1.5 font-bold text-label">
                          <span>{d.flag}</span>
                          <span>{d.name}</span>
                        </div>
                        <div className="mt-1 text-label2">
                          Readiness: <span className="font-semibold text-label">{d.pct}%</span> ({d.done}/{d.total} docs)
                        </div>
                        {d.activity > 0 && (
                          <div className="text-[11px] text-[#0a84ff]">
                            {d.activity} logged cases & PDFs
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="pct"
                  name="Readiness"
                  unit="%"
                  radius={[8, 8, 4, 4]}
                  maxBarSize={36}
                  background={{ fill: "rgba(120,120,128,0.08)", radius: 8 }}
                >
                  {stats.readinessData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={entry.pct === 100 ? "#34c759" : entry.color}
                      fillOpacity={entry.pct > 0 ? 0.92 : 0.25}
                      style={{ cursor: onSelectCountry ? "pointer" : "default" }}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {onSelectCountry && (
            <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pt-1">
              {stats.readinessData.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCountry(c.id)}
                  className="press flex shrink-0 items-center gap-1 rounded-full bg-fill/65 px-2 py-1 text-[10.5px] font-semibold text-label2 transition-colors hover:bg-[#0a84ff]/12 hover:text-[#0a84ff]"
                >
                  <span>{c.flag}</span>
                  <span>{c.code}</span>
                  <span className="tabular-nums opacity-75">{c.pct}%</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </motion.div>
  );
}
