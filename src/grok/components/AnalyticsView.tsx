// @ts-nocheck
import { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Activity, CheckCircle2, XCircle, Clock, ShieldCheck } from "lucide-react";
import { useStore } from "../lib/store";
import VisaAnalyticsChart from "./VisaAnalyticsChart";
import { LargeTitle } from "./ui";
import { cn } from "../utils/cn";

export default function AnalyticsView() {
  const events = useStore((s) => s.events) ?? [];
  const bots = useStore((s) => s.bots) ?? [];

  const { daily, totals, byAgent, verdicts } = useMemo(() => {
    const now = new Date();
    const days: { key: string; label: string; started: number; completed: number; failed: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push({
        key: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString([], { weekday: "short" }),
        started: 0,
        completed: 0,
        failed: 0,
      });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));
    const agentMap = new Map<string, { name: string; started: number; completed: number; failed: number }>();
    const vCounts = { GREEN: 0, AMBER: 0, RED: 0 };
    let started = 0;
    let completed = 0;
    let failed = 0;
    let durSum = 0;
    let durCount = 0;

    const weekAgo = now.getTime() - 7 * 86400 * 1000;
    for (const ev of events) {
      if (ev.time < weekAgo) continue;
      const k = new Date(ev.time).toISOString().slice(0, 10);
      const bucket = dayMap.get(k);
      if (!agentMap.has(ev.botId)) {
        agentMap.set(ev.botId, { name: ev.botName || ev.botId, started: 0, completed: 0, failed: 0 });
      }
      const ag = agentMap.get(ev.botId)!;
      if (ev.kind === "start") {
        started++;
        ag.started++;
        if (bucket) bucket.started++;
      } else if (ev.kind === "complete") {
        completed++;
        ag.completed++;
        if (bucket) bucket.completed++;
        if (ev.durationMs) {
          durSum += ev.durationMs;
          durCount++;
        }
        if (ev.verdict && ev.verdict in vCounts) vCounts[ev.verdict]++;
      } else if (ev.kind === "fail") {
        failed++;
        ag.failed++;
        if (bucket) bucket.failed++;
      }
    }

    const rate = started ? Math.round((completed / started) * 100) : 0;
    const avgSec = durCount ? Math.round(durSum / durCount / 1000) : 0;

    return {
      daily: days,
      totals: { started, completed, failed, rate, avgSec },
      byAgent: Array.from(agentMap.values()).sort((a, b) => b.started - a.started),
      verdicts: vCounts,
    };
  }, [events]);

  return (
    <div className="h-full overflow-y-auto pb-12">
      <LargeTitle
        title="Weekly Analytics"
        sub="Live task starts, completions, failures & visa verdict trends across the last 7 days."
      />

      <div className="space-y-5 px-4 md:px-7">
        {/* KPI cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Started (7d)", val: totals.started, icon: Activity, color: "#007aff" },
            { label: "Completed", val: totals.completed, icon: CheckCircle2, color: "#34c759" },
            { label: "Failed", val: totals.failed, icon: XCircle, color: "#ff3b30" },
            { label: "Avg Time", val: totals.avgSec ? `${totals.avgSec}s` : "—", icon: Clock, color: "#5e5ce6" },
          ].map((k) => (
            <div key={k.label} className="lg-panel rounded-[20px] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-label2">{k.label}</span>
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-[10px] text-white"
                  style={{ background: k.color }}
                >
                  <k.icon size={15} />
                </span>
              </div>
              <div className="mt-2 text-[26px] font-bold tracking-tight">{k.val}</div>
            </div>
          ))}
        </div>

        {/* Recharts Visa Success Rates & Document Readiness */}
        <VisaAnalyticsChart embedded />

        {/* 7-day chart */}
        <div className="lg-panel rounded-[22px] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="text-[15.5px] font-semibold">7-Day Agent Activity</div>
              <div className="text-[12px] text-label2">Completion rate: {totals.rate}% across {bots.length} agents</div>
            </div>
            <div className="flex items-center gap-3 text-[11.5px] text-label2">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#007aff]" />Started</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#34c759]" />Done</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#ff3b30]" />Failed</span>
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily} barGap={3}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: "var(--label2)" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "var(--label2)" }} axisLine={false} tickLine={false} width={28} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 14,
                    border: "1px solid var(--sep)",
                    background: "var(--surface)",
                    fontSize: 12.5,
                  }}
                />
                <Bar dataKey="started" name="Started" fill="#007aff" radius={[6, 6, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#34c759" radius={[6, 6, 0, 0]} />
                <Bar dataKey="failed" name="Failed" fill="#ff3b30" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Visa Verdicts */}
        <div className="lg-panel rounded-[22px] p-4">
          <div className="mb-3 flex items-center gap-2 text-[15px] font-semibold">
            <ShieldCheck size={17} className="text-[#ff9500]" /> Visa Verdict Distribution (7d)
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { label: "GREEN", count: verdicts.GREEN, cls: "bg-[#34c759]/12 text-[#248a3d] dark:text-[#30d158]" },
              { label: "AMBER", count: verdicts.AMBER, cls: "bg-[#ff9500]/12 text-[#b36200] dark:text-[#ff9f0a]" },
              { label: "RED", count: verdicts.RED, cls: "bg-[#ff3b30]/12 text-[#c4271d] dark:text-[#ff453a]" },
            ].map((v) => (
              <div key={v.label} className={cn("rounded-[16px] p-3 text-center", v.cls)}>
                <div className="text-[24px] font-bold">{v.count}</div>
                <div className="text-[11.5px] font-semibold tracking-wider">{v.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Breakdown by agent */}
        <div className="lg-panel rounded-[22px] p-4">
          <div className="mb-3 text-[15px] font-semibold">By Agent</div>
          {byAgent.length === 0 ? (
            <div className="py-8 text-center text-[13.5px] text-label2">
              No tasks logged yet — run any agent or analyze a visa case to populate live weekly metrics.
            </div>
          ) : (
            <div className="divide-y divide-fill2">
              {byAgent.map((a) => (
                <div key={a.name} className="flex items-center justify-between py-2.5 text-[14px]">
                  <span className="font-semibold">{a.name}</span>
                  <div className="flex items-center gap-3 text-[12.5px]">
                    <span className="text-[#007aff]">{a.started} started</span>
                    <span className="text-[#34c759]">{a.completed} done</span>
                    <span className="text-[#ff3b30]">{a.failed} fail</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
