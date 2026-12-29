// @ts-nocheck
import { useMemo, useState } from "react";
import { Search, Plus } from "lucide-react";
import type { Bot } from "@/grok/lib/store";
import { cn } from "@/grok/utils/cn";
import { hapticTap } from "@/lib/haptics";
import LargeTitle from "@/components/ios/LargeTitle";

function timeLabel(ts?: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const diffDays = Math.round((now.getTime() - d.getTime()) / 86400000);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { day: "2-digit", month: "short" });
}

/**
 * Chats home for phones: a clean, grouped conversation list in the app's own
 * liquid-glass language (not a clone of any other product). Large title on top,
 * rounded search field, inset dividers, squircle agent avatars.
 */
export default function ChatsList({
  bots,
  activeId,
  onSelect,
  onCreate,
  lastMessageAt,
}: {
  bots: Bot[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate?: () => void;
  lastMessageAt?: Record<string, number>;
}) {
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? bots.filter((b) => `${b.name} ${b.title}`.toLowerCase().includes(q))
      : bots;
    return [...list].sort(
      (a, b) => (lastMessageAt?.[b.id] ?? 0) - (lastMessageAt?.[a.id] ?? 0),
    );
  }, [bots, query, lastMessageAt]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <LargeTitle
        title="Chats"
        subtitle={`${bots.length} agent${bots.length === 1 ? "" : "s"} ready`}
        trailing={
          onCreate ? (
            <button
              type="button"
              aria-label="New agent"
              onClick={() => {
                hapticTap();
                onCreate();
              }}
              className="ios-chats-new"
            >
              <Plus size={18} strokeWidth={2.4} />
            </button>
          ) : null
        }
      />

      <div className="ios-chats-searchwrap">
        <label className="ios-chats-search">
          <Search size={15} strokeWidth={2.2} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search agents and cases"
            inputMode="search"
            aria-label="Search chats"
          />
        </label>
      </div>

      <div className="ios-momentum flex-1 overflow-y-auto px-3 pb-24">
        {rows.length === 0 ? (
          <div className="ios-chats-empty">
            <p className="font-display text-[17px] font-semibold">No agents yet</p>
            <p className="mt-1 text-[13px] text-label2">
              Create an agent to start a case, check a checklist or browse a portal.
            </p>
          </div>
        ) : (
          <ul className="ios-chats-group">
            {rows.map((bot) => {
              const active = bot.id === activeId;
              return (
                <li key={bot.id}>
                  <button
                    type="button"
                    onClick={() => {
                      hapticTap();
                      onSelect(bot.id);
                    }}
                    className={cn("ios-chats-row", active && "is-active")}
                  >
                    <span
                      className={cn("ios-chats-avatar", `shape-${bot.shape ?? "circle"}`)}
                      style={{ background: bot.color ?? "#007aff" }}
                      aria-hidden
                    >
                      {(bot.name ?? "?").slice(0, 1).toUpperCase()}
                    </span>
                    <span className="ios-chats-text">
                      <span className="ios-chats-top">
                        <span className="ios-chats-name">{bot.name}</span>
                        <span className="ios-chats-time">
                          {timeLabel(lastMessageAt?.[bot.id])}
                        </span>
                      </span>
                      <span className="ios-chats-preview">
                        {bot.title || "Ready when you are"}
                      </span>
                    </span>
                    <span className="ios-chats-chevron" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
