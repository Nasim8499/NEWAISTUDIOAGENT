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
  Globe,
} from "lucide-react";
import { useStore, useRuntime } from "../lib/store";
import BotAvatar from "./BotAvatar";
import { PWAInstallButton } from "./PWAInstall";
import { cn } from "../utils/cn";

export type Section = "agents" | "visa" | "profile";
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
  { id: "visa", label: "Visa" },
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
        "sidebar-soft relative z-20 flex h-full shrink-0 flex-col overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(.22,1,.36,1)]",
        mobile ? "pt-safe w-[82vw] max-w-[300px] rounded-r-[24px]" : c ? "w-[74px] rounded-[24px]" : "w-[268px] rounded-[24px]",
      )}
    >
      {/* Brand header */}
      <div className={cn("flex items-center gap-2.5 px-4 pt-5 pb-4", c && "flex-col px-2")}>
        <Logo size={c ? 36 : 34} />
        {!c && (
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-[16.5px] font-semibold tracking-tight text-label">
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

      {/* Clean Visa Hub shortcut + agent roster */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-4">
        <div className="mb-4 pt-0.5">
          <button
            type="button"
            onClick={() => {
              setSection("visa");
              if (mobile) close();
            }}
            title="Visa Hub — Country files, PDFs & Google Drive"
            className={cn(
              "press flex w-full items-center gap-3 rounded-full text-left transition-all duration-200",
              c ? "justify-center p-2" : "px-3.5 py-2.5",
              section === "visa"
                ? "bg-[#e8f0fe] text-[#1a56db] dark:bg-[#1a73e8]/22 dark:text-[#8ab4f8]"
                : "text-label hover:bg-black/[0.035] dark:hover:bg-white/[0.06]",
            )}
          >
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors",
                section === "visa"
                  ? "bg-[#1a73e8]/12 text-[#1a56db] dark:bg-[#8ab4f8]/20 dark:text-[#8ab4f8]"
                  : "bg-black/[0.045] text-label2 dark:bg-white/[0.08]",
              )}
            >
              <Globe size={15} strokeWidth={2} />
            </span>
            {!c && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold leading-tight">
                  Visa
                </div>
                <div
                  className={cn(
                    "truncate text-[11px] font-normal",
                    section === "visa" ? "text-[#1a56db]/75 dark:text-[#8ab4f8]/80" : "text-label3",
                  )}
                >
                  8 Countries · PDFs · Drive
                </div>
              </div>
            )}
          </button>
        </div>

        {!c && (
          <div className="flex items-center justify-between px-3.5 pt-1 pb-2.5">
            <span className="text-[11.5px] font-medium text-label3">
              Agents
            </span>
            {onNewBot && (
              <button
                onClick={() => {
                  onNewBot();
                  if (mobile) close();
                }}
                title="New agent"
                className="press flex h-6 w-6 items-center justify-center rounded-full text-label2 hover:bg-black/[0.05] hover:text-label dark:hover:bg-white/[0.08]"
              >
                <Plus size={14} strokeWidth={2.2} />
              </button>
            )}
          </div>
        )}
        <div className="space-y-1">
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
                  "press group relative flex w-full items-center gap-3 rounded-full text-left transition-all duration-200",
                  c ? "justify-center p-1.5" : "px-3 py-2",
                  active
                    ? "bg-[#e8f0fe] text-[#1a56db] font-semibold dark:bg-[#1a73e8]/22 dark:text-[#8ab4f8]"
                    : "text-label hover:bg-black/[0.035] dark:hover:bg-white/[0.06]",
                )}
              >
                <BotAvatar
                  shape={bot.shape}
                  color={bot.color}
                  status={status}
                  size={c ? 30 : 26}
                  ring={false}
                />
                {!c && (
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-[13.5px] tracking-[-0.01em]",
                      active ? "font-semibold" : "font-medium text-label/90",
                    )}
                  >
                    {bot.name}
                  </span>
                )}
                {!c && status === "working" && (
                  <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#34c759]" />
                )}
                {!c && !!bot.unread && bot.unread > 0 && !active && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#1a73e8] px-1.5 text-[10.5px] font-semibold tabular-nums text-white">
                    {bot.unread}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer — PWA install + Profile hub */}
      <div className={cn("pb-safe border-t border-black/[0.05] px-3 py-3 dark:border-white/[0.07]", c && "flex flex-col items-center gap-2 px-2")}>
        {!c && (
          <div className="mb-2.5 empty:hidden">
            <PWAInstallButton className="w-full justify-center h-8 text-[12px]" />
          </div>
        )}
        {c ? (
          <button
            onClick={() => setSection("profile")}
            title="Profile"
            className={cn(
              "press flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#5e5ce6] to-[#bf5af2] text-[13.5px] font-semibold text-white shadow-sm transition-transform",
              isProfileActive && "ring-2 ring-[#1a73e8] ring-offset-2 ring-offset-[var(--surface)]",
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
                "press flex min-w-0 flex-1 items-center gap-2.5 rounded-full py-1.5 pr-3 pl-1.5 text-left transition-all",
                isProfileActive
                  ? "bg-[#e8f0fe] text-[#1a56db] dark:bg-[#1a73e8]/22 dark:text-[#8ab4f8]"
                  : "hover:bg-black/[0.035] dark:hover:bg-white/[0.06]",
              )}
            >
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1a73e8] via-[#5e5ce6] to-[#8b5cf6] text-[12.5px] font-semibold text-white shadow-sm">
                {(settings.userName || "U").slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold leading-tight">
                  {settings.userName || "Profile"}
                </div>
                <div className="flex items-center gap-1 text-[11px] font-normal text-label3">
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
              className="press lg-pill flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-label2 hover:text-label"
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
