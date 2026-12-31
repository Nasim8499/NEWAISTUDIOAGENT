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
  Workflow,
  Mail,
  HardDrive,
} from "lucide-react";
import { motion } from "motion/react";
import { useStore, useRuntime } from "../lib/store";
import BotAvatar from "./BotAvatar";
import { PWAInstallButton } from "./PWAInstall";
import { cn } from "../utils/cn";

export type Section = "agents" | "visa" | "automations" | "gmail" | "drive" | "profile";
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
  { id: "visa", label: "Visa Hub" },
  { id: "automations", label: "Automations" },
  { id: "gmail", label: "Gmail" },
  { id: "drive", label: "Drive" },
  { id: "profile", label: "Profile" },
];

export function Logo({ size = 38 }: { size?: number }) {
  return (
    <div
      className="logo-shine relative flex shrink-0 items-center justify-center border border-white/40 text-white"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        background: "linear-gradient(145deg,#0a84ff 0%,#5e5ce6 52%,#bf5af2 100%)",
      }}
    >
      <Compass size={Math.round(size * 0.56)} strokeWidth={2.2} className="drop-shadow-sm" />
    </div>
  );
}

const WORKSPACE_LINKS: {
  id: Section;
  label: string;
  sub: string;
  icon: typeof Globe;
  gradient: string;
  activeBg: string;
  activeText: string;
}[] = [
  {
    id: "visa",
    label: "Visa Hub",
    sub: "Countries · PDFs · Stats",
    icon: Globe,
    gradient: "linear-gradient(145deg,#0a84ff,#0055d4)",
    activeBg: "bg-[#007aff]/12 dark:bg-[#0a84ff]/22",
    activeText: "text-[#0066dc] dark:text-[#8ab4f8]",
  },
  {
    id: "automations",
    label: "Automations",
    sub: "Live agent workflows",
    icon: Workflow,
    gradient: "linear-gradient(145deg,#bf5af2,#8944ab)",
    activeBg: "bg-[#af52de]/12 dark:bg-[#bf5af2]/22",
    activeText: "text-[#8e2cb8] dark:text-[#e5a8ff]",
  },
  {
    id: "gmail",
    label: "Gmail",
    sub: "Inbox · Read · Reply",
    icon: Mail,
    gradient: "linear-gradient(145deg,#ff453a,#d70015)",
    activeBg: "bg-[#ff3b30]/12 dark:bg-[#ff453a]/20",
    activeText: "text-[#c4271d] dark:text-[#ff8a80]",
  },
  {
    id: "drive",
    label: "Google Drive",
    sub: "Files · Docs · Upload",
    icon: HardDrive,
    gradient: "linear-gradient(145deg,#34c759,#1a8f3d)",
    activeBg: "bg-[#34c759]/12 dark:bg-[#30d158]/20",
    activeText: "text-[#1d7a36] dark:text-[#7ee797]",
  },
];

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
  const flowRuns = useRuntime((s) => s.flowRuns);
  const setRT = useRuntime((s) => s.set);

  const c = !!collapsed && !mobile;
  const dark = settings.theme === "dark";
  const close = () => setRT({ drawer: false });
  const isProfileActive = section === "profile";
  const anyFlowRunning = Object.values(flowRuns ?? {}).some((r: any) => r?.running);

  return (
    <aside
      className={cn(
        "sidebar-soft relative z-20 flex h-full shrink-0 flex-col overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(.22,1,.36,1)]",
        mobile
          ? "pt-safe w-[84vw] max-w-[324px] rounded-r-[28px]"
          : c
            ? "w-[82px] rounded-[26px]"
            : "w-[292px] rounded-[26px]",
      )}
    >
      {/* Glossy Apple Brand Header */}
      <div className={cn("flex items-center gap-3 px-4 pt-5 pb-3.5", c && "flex-col gap-2.5 px-2")}>
        <Logo size={c ? 40 : 38} />
        {!c && (
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-[18px] font-bold tracking-tight text-label">
              VisaHOBe
            </div>
            <div className="truncate text-[11.5px] font-medium text-label3">
              AI Agent Workspace
            </div>
          </div>
        )}
        <div className={cn("flex items-center gap-1.5", c && "flex-col")}>
          <button
            onClick={() => setSettings((s) => ({ ...s, theme: dark ? "light" : "dark" }))}
            title={dark ? "Light mode" : "Dark mode"}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="press lg-pill relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full"
          >
            <Sun
              size={16}
              className={cn(
                "absolute text-[#ff9f0a] transition-all duration-500",
                dark ? "translate-y-6 rotate-90 opacity-0" : "translate-y-0 opacity-100",
              )}
            />
            <Moon
              size={15}
              className={cn(
                "absolute text-[#5e5ce6] transition-all duration-500",
                dark ? "translate-y-0 opacity-100" : "-translate-y-6 -rotate-90 opacity-0",
              )}
            />
          </button>
          {mobile ? (
            <button
              onClick={close}
              aria-label="Close sidebar"
              className="press lg-pill flex h-9 w-9 items-center justify-center rounded-full"
            >
              <X size={17} />
            </button>
          ) : (
            <button
              onClick={() => setCollapsed?.(!c)}
              title={c ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={c ? "Expand sidebar" : "Collapse sidebar"}
              className="press lg-pill flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-label2 hover:text-label"
            >
              {c ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Navigation Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-4">
        {/* Direct Workspace & Google Apps Pages */}
        {!c && (
          <div className="px-3 pt-1 pb-2 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-label3">
            Workspace
          </div>
        )}
        <nav className="mb-4 space-y-1.5" aria-label="Workspace pages">
          {WORKSPACE_LINKS.map((item) => {
            const active = section === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  if (mobile) close();
                }}
                title={`${item.label} — ${item.sub}`}
                className={cn(
                  "press relative flex w-full items-center gap-3 rounded-[18px] text-left transition-colors duration-200",
                  c ? "justify-center p-2" : "px-3 py-2.5",
                  active
                    ? item.activeText
                    : "text-label hover:bg-black/[0.035] dark:hover:bg-white/[0.06]",
                )}
              >
                {active && (
                  <motion.span
                    layoutId={mobile ? "sidebar-active-mobile" : "sidebar-active-desktop"}
                    transition={{ type: "spring", stiffness: 440, damping: 34 }}
                    className={cn(
                      "pointer-events-none absolute inset-0 rounded-[18px] border border-white/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_6px_18px_-6px_rgba(15,23,42,0.1)] dark:border-white/10",
                      item.activeBg,
                    )}
                  />
                )}
                <span
                  className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_12px_rgba(15,23,42,0.16)]"
                  style={{ background: item.gradient }}
                >
                  <Icon size={16} strokeWidth={2.1} />
                  {item.id === "automations" && anyFlowRunning && (
                    <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 animate-pulse rounded-full border-2 border-white bg-[#34c759]" />
                  )}
                </span>
                {!c && (
                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-semibold leading-tight">
                      {item.label}
                    </div>
                    <div
                      className={cn(
                        "truncate text-[11.5px] font-normal",
                        active ? "opacity-80" : "text-label3",
                      )}
                    >
                      {item.sub}
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* Subtle divider */}
        <div className="mx-3 mb-3 h-px bg-black/[0.06] dark:bg-white/[0.08]" />

        {/* Agents Roster */}
        {!c && (
          <div className="flex items-center justify-between px-3 pb-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-label3">
              AI Agents
            </span>
            {onNewBot && (
              <button
                onClick={() => {
                  onNewBot();
                  if (mobile) close();
                }}
                title="Create new agent"
                aria-label="Create new agent"
                className="press lg-pill flex h-7 w-7 items-center justify-center rounded-full text-label2 hover:text-[#007aff]"
              >
                <Plus size={15} strokeWidth={2.4} />
              </button>
            )}
          </div>
        )}
        <div className="space-y-1.5">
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
                  "press group relative flex w-full items-center gap-3 rounded-[18px] text-left transition-colors duration-200",
                  c ? "justify-center p-2" : "px-3 py-2.5",
                  active
                    ? "text-[#0066dc] dark:text-[#8ab4f8]"
                    : "text-label hover:bg-black/[0.035] dark:hover:bg-white/[0.06]",
                )}
              >
                {active && (
                  <motion.span
                    layoutId={mobile ? "sidebar-active-mobile" : "sidebar-active-desktop"}
                    transition={{ type: "spring", stiffness: 440, damping: 34 }}
                    className="pointer-events-none absolute inset-0 rounded-[18px] border border-white/65 bg-[#007aff]/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_6px_18px_-6px_rgba(0,122,255,0.16)] dark:border-white/10 dark:bg-[#0a84ff]/22"
                  />
                )}
                <div className="relative z-10 shrink-0">
                  <BotAvatar
                    shape={bot.shape}
                    color={bot.color}
                    status={status}
                    size={c ? 34 : 30}
                    ring={false}
                  />
                </div>
                {!c && (
                  <span
                    className={cn(
                      "relative z-10 min-w-0 flex-1 truncate text-[14.5px] tracking-[-0.01em]",
                      active ? "font-semibold" : "font-medium text-label/90",
                    )}
                  >
                    {bot.name}
                  </span>
                )}
                {!c && status === "working" && (
                  <span className="relative z-10 h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#34c759]" />
                )}
                {!c && !!bot.unread && bot.unread > 0 && !active && (
                  <span className="relative z-10 flex h-5 min-w-[21px] items-center justify-center rounded-full bg-[#007aff] px-1.5 text-[11px] font-bold tabular-nums text-white shadow-sm">
                    {bot.unread}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Glossy Footer — PWA Install + Profile + Language */}
      <div
        className={cn(
          "pb-safe border-t border-black/[0.06] px-3 py-3 dark:border-white/[0.08]",
          c && "flex flex-col items-center gap-2 px-2",
        )}
      >
        {!c && (
          <div className="mb-2.5 empty:hidden">
            <PWAInstallButton className="h-9 w-full justify-center text-[13px] font-semibold" />
          </div>
        )}
        {c ? (
          <button
            onClick={() => setSection("profile")}
            title="Profile & Settings"
            className={cn(
              "press flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#0a84ff] via-[#5e5ce6] to-[#bf5af2] text-[15px] font-bold text-white shadow-md",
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
                "press relative flex min-w-0 flex-1 items-center gap-2.5 rounded-[18px] py-2 pr-3 pl-2 text-left transition-all",
                isProfileActive
                  ? "bg-[#007aff]/12 text-[#0066dc] dark:bg-[#0a84ff]/22 dark:text-[#8ab4f8]"
                  : "hover:bg-black/[0.035] dark:hover:bg-white/[0.06]",
              )}
            >
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0a84ff] via-[#5e5ce6] to-[#bf5af2] text-[14px] font-bold text-white shadow-sm">
                {(settings.userName || "U").slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold leading-tight">
                  {settings.userName || "Profile"}
                </div>
                <div className="flex items-center gap-1 text-[11.5px] font-normal text-label3">
                  <UserRound size={11.5} /> Profile & Settings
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
              className="press lg-pill flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-label2 hover:text-label"
            >
              <Languages size={13.5} />
              {settings.language === "bn" ? "বাংলা" : settings.language === "en" ? "EN" : "Auto"}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
