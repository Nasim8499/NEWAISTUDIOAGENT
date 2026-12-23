// @ts-nocheck
import {
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Languages,
  UserRound,
  Plus,
  Compass,
} from "lucide-react";
import { useStore, useRuntime } from "../lib/store";
import BotAvatar from "./BotAvatar";
import { cn } from "../utils/cn";

export type Section = "agents" | "profile";
export type ProfileTab =
  | "overview"
  | "history"
  | "files"
  | "intake"
  | "analytics"
  | "skills"
  | "browser"
  | "brain"
  | "automations"
  | "routines"
  | "connections"
  | "workspace"
  | "settings";

export const NAV: { id: Section; label: string }[] = [
  { id: "agents", label: "Agents" },
  { id: "profile", label: "Profile" },
];

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <div
      className="logo-shine relative flex shrink-0 items-center justify-center border-solid text-white"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        background: "linear-gradient(140deg,#0a84ff 0%,#5e5ce6 52%,#bf5af2 100%)",
      }}
    >
      <Compass size={Math.round(size * 0.56)} strokeWidth={2.2} className="drop-shadow-sm" />
    </div>
  );
}

export default function Sidebar({
  section,
  setSection,
  activeId,
  onSelectBot,
  onNewBot,
  collapsed,
  setCollapsed,
  mobile,
}: {
  section: Section;
  setSection: (s: Section) => void;
  onOpenProfileTab?: (t: ProfileTab) => void;
  activeId: string | null;
  onSelectBot: (id: string) => void;
  onNewBot?: () => void;
  collapsed?: boolean;
  setCollapsed?: (v: boolean) => void;
  mobile?: boolean;
}) {
  const bots = useStore((s) => s.bots);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const live = useRuntime((s) => s.live);
  const setRT = useRuntime((s) => s.set);

  const c = !!collapsed && !mobile;
  const dark = settings.theme === "dark";
  const close = () => setRT({ drawer: false });
  const isProfileActive = section === "profile";

  return (
    <aside
      className={cn(
        "lg-panel relative z-20 flex h-full shrink-0 flex-col overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(.2,.9,.25,1)]",
        mobile ? "pt-safe w-[82vw] max-w-[296px] rounded-r-[28px]" : c ? "w-[72px] rounded-[26px]" : "w-[260px] rounded-[26px]",
      )}
    >
      {/* Brand header */}
      <div className={cn("flex items-center gap-2.5 px-3 pt-4 pb-3", c && "flex-col")}>
        <Logo size={c ? 36 : 34} />
        {!c && (
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-[17px] font-extrabold tracking-tight">
              VisaHOBe
            </div>
          </div>
        )}
        <button
          onClick={() => setSettings((s) => ({ ...s, theme: dark ? "light" : "dark" }))}
          title={dark ? "Light mode" : "Dark mode"}
          className="press lg-pill relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full"
        >
          <Sun
            size={15}
            className={cn(
              "absolute text-[#ff9f0a] transition-all duration-500",
              dark ? "translate-y-6 rotate-90 opacity-0" : "translate-y-0 opacity-100",
            )}
          />
          <Moon
            size={14}
            className={cn(
              "absolute text-[#5e5ce6] transition-all duration-500",
              dark ? "translate-y-0 opacity-100" : "-translate-y-6 -rotate-90 opacity-0",
            )}
          />
        </button>
        {mobile ? (
          <button
            onClick={close}
            className="press lg-pill flex h-8 w-8 items-center justify-center rounded-full"
          >
            <X size={16} />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed?.(!c)}
            title={c ? "Expand" : "Collapse"}
            className="press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-fill"
          >
            {c ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        )}
      </div>

      {/* Clean agent roster */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 pb-3">
        {!c && (
          <div className="flex items-center justify-between px-2.5 pt-1 pb-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-label3">
              Agents
            </span>
            {onNewBot && (
              <button
                onClick={() => {
                  onNewBot();
                  if (mobile) close();
                }}
                title="New agent"
                className="press flex h-6 w-6 items-center justify-center rounded-full bg-fill/80 text-label2 hover:text-[#007aff]"
              >
                <Plus size={13} strokeWidth={2.6} />
              </button>
            )}
          </div>
        )}
        <div className="space-y-0.5">
          {bots.map((bot) => {
            const status = live[bot.id] && bot.status !== "waiting" ? "working" : bot.status;
            const active = section === "agents" && activeId === bot.id;
            return (
              <button
                key={bot.id}
                title={bot.name}
                onClick={() => {
                  onSelectBot(bot.id);
                  if (mobile) close();
                }}
                className={cn(
                  "press group relative flex w-full items-center gap-2.5 rounded-[14px] text-left transition-all duration-200",
                  c ? "justify-center p-1.5" : "px-2.5 py-2",
                  active
                    ? "bg-[#007aff] text-white shadow-[0_6px_18px_rgba(0,122,255,.28)]"
                    : "hover:bg-[var(--surface)]/65 active:bg-fill",
                )}
              >
                <BotAvatar
                  shape={bot.shape}
                  color={active ? "#ffffff" : bot.color}
                  status={status}
                  size={c ? 32 : 28}
                  ring={false}
                />
                {!c && (
                  <span className="font-display min-w-0 flex-1 truncate text-[14px] font-semibold tracking-tight">
                    {bot.name}
                  </span>
                )}
                {!c && status === "working" && (
                  <span
                    className={cn(
                      "h-2 w-2 shrink-0 animate-pulse rounded-full",
                      active ? "bg-white" : "bg-[#34c759]",
                    )}
                  />
                )}
                {!c && !!bot.unread && bot.unread > 0 && !active && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#007aff] px-1.5 text-[10.5px] font-bold text-white">
                    {bot.unread}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer — Profile hub */}
      <div className={cn("pb-safe border-t border-sep p-2.5", c && "flex flex-col items-center gap-2")}>
        {c ? (
          <button
            onClick={() => setSection("profile")}
            title="Profile"
            className={cn(
              "press flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#5e5ce6] to-[#bf5af2] text-[13.5px] font-bold text-white shadow-md transition-transform",
              isProfileActive && "ring-2 ring-[#007aff] ring-offset-2 ring-offset-[var(--surface)]",
            )}
          >
            {(settings.userName || "U").slice(0, 1).toUpperCase()}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSection("profile");
                if (mobile) close();
              }}
              className={cn(
                "press flex min-w-0 flex-1 items-center gap-2.5 rounded-[14px] p-1.5 text-left transition-all",
                isProfileActive
                  ? "bg-[var(--surface)] shadow-[0_4px_14px_rgba(0,0,0,.08)] ring-1 ring-[#007aff]/30"
                  : "hover:bg-[var(--surface)]/60",
              )}
            >
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0a84ff] via-[#5e5ce6] to-[#bf5af2] text-[13px] font-bold text-white shadow-sm">
                {(settings.userName || "U").slice(0, 1).toUpperCase()}
                <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface)] bg-[#34c759]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display truncate text-[13.5px] font-bold">
                  {settings.userName || "Profile"}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-label2">
                  <UserRound size={11} /> Profile & Skills
                </div>
              </div>
            </button>
            <button
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  language: s.language === "bn" ? "en" : s.language === "en" ? "auto" : "bn",
                }))
              }
              title="Reply language"
              className="press lg-pill flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold"
            >
              <Languages size={12.5} />
              {settings.language === "bn" ? "বাংলা" : settings.language === "en" ? "EN" : "Auto"}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
