// @ts-nocheck
import { CheckCircle2, AlertCircle, Globe, Sparkles } from "lucide-react";
import { useStore, useRuntime, PROVIDERS } from "../lib/store";
import BotAvatar from "./BotAvatar";

export default function SetupStatus({ onFix }: { onFix?: () => void }) {
  const bots = useStore((s) => s.bots);
  const aiStatus = useRuntime((s) => s.aiStatus);
  const isReady = (provider: string) =>
    provider === "gemini" ? !!aiStatus?.gemini : true;
  const ready = bots.filter((b) => isReady(b.provider)).length;

  return (
    <div className="mb-7 rounded-[22px] bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-[16px] font-semibold">Agent status</div>
          <div className="text-[13px] text-label2">{ready} of {bots.length} ready · server-managed free AI</div>
        </div>
        <div className="h-2 w-28 overflow-hidden rounded-full bg-fill2">
          <div className="h-full rounded-full bg-[#34c759] transition-all" style={{ width: `${bots.length ? (ready / bots.length) * 100 : 0}%` }} />
        </div>
      </div>

      <div className="divide-y divide-fill2">
        {bots.map((b) => {
          const ok = isReady(b.provider);
          return (
            <div key={b.id} className="flex items-center gap-3 py-2.5">
              <BotAvatar shape={b.shape} color={b.color} status="idle" size={30} ring={false} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-medium">{b.name}</div>
                <div className="truncate text-[12.5px] text-label2">{PROVIDERS[b.provider]?.label ?? b.provider} · {b.model}</div>
              </div>
              {ok ? (
                <span className="flex items-center gap-1 text-[13px] font-semibold text-[#34c759]"><CheckCircle2 size={16} />Ready</span>
              ) : (
                <button onClick={onFix} className="press flex items-center gap-1 rounded-full bg-[#ff9500]/15 px-3 py-1.5 text-[13px] font-semibold text-[#ff9500]"><AlertCircle size={15} />Add Secret</button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-[16px] bg-[#007aff]/10 p-3.5">
        <div className="mb-1.5 text-[14px] font-semibold text-[#007aff]">Live Browser & Search</div>
        <div className="flex items-start gap-2 text-[13px] leading-snug text-label">
          <Globe size={16} className="mt-0.5 shrink-0 text-[#34c759]" />
          <span>Real-time free web search, server-side page reading, and live iframe preview work on all devices automatically.</span>
        </div>
        <div className="mt-1.5 flex items-start gap-2 text-[13px] leading-snug text-label">
          <Sparkles size={16} className="mt-0.5 shrink-0 text-[#4d6bfe]" />
          <span>Add optional <code className="rounded bg-fill px-1">OPENCODE_API_KEY</code>, <code className="rounded bg-fill px-1">GEMINI_API_KEY</code>, or <code className="rounded bg-fill px-1">RUN_CLOUD_API_KEY</code> in <b>Settings → Secrets</b>.</span>
        </div>
      </div>
    </div>
  );
}
