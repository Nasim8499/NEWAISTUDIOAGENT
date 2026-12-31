// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Loader2,
  MessageCircle,
  Mic,
  Plug,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  CheckCircle2,
  XCircle,
  Globe,
  Brain,
  Workflow,
  Repeat,
  Settings,
  FolderOpen,
  UserRound,
  ArrowLeft,
  FileSearch,
  BarChart3,
  Code2,
  History,
  FileDown,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useStore, useRuntime, PROVIDERS, type Provider } from "../lib/store";
import { CONNECTORS, connValues, connReady, type Connector } from "../lib/connectors";
import { SKILLS } from "../lib/skills";
import { createDictation, pickLang, voiceSupported } from "../lib/voice";
import GitHubPanel, { GitHubCard, useGitHub } from "./GitHubPanel";
import PluginsView from "./PluginsView";
import ChannelsView from "./ChannelsView";
import BrainView from "./BrainView";
import AutomationsView from "./AutomationsView";
import WorkspaceView from "./WorkspaceView";
import SkillsEditor from "./SkillsEditor";
import VisaIntakeView from "./VisaIntakeView";
import AnalyticsView from "./AnalyticsView";
import { BrowserView, RoutinesView, ConnectionsView, SettingsView } from "./Sections";
import { CHANNEL_INFO, channelReady } from "../lib/channels";
import { Group, Row, Toggle, Sheet, Field, inputCls, Segmented } from "./ui";
import { PWAInstallButton } from "./PWAInstall";
import type { ProfileTab } from "./Sidebar";
import { cn } from "../utils/cn";

const PROFILE_TABS: { id: ProfileTab; label: string; icon: typeof UserRound; color: string }[] = [
  { id: "overview", label: "Overview", icon: UserRound, color: "#5e5ce6" },
  { id: "history", label: "History", icon: History, color: "#007aff" },
  { id: "files", label: "Files", icon: FolderOpen, color: "#ff2d55" },
  { id: "intake", label: "Case Intake", icon: FileSearch, color: "#ff9500" },
  { id: "analytics", label: "Analytics", icon: BarChart3, color: "#34c759" },
  { id: "skills", label: "Skills & Code", icon: Code2, color: "#bf5af2" },
  { id: "browser", label: "Browser", icon: Globe, color: "#007aff" },
  { id: "brain", label: "Brain", icon: Brain, color: "#ff2d55" },
  { id: "automations", label: "Automations", icon: Workflow, color: "#af52de" },
  { id: "routines", label: "Routines", icon: Repeat, color: "#ff9500" },
  { id: "connections", label: "Models & Server", icon: Plug, color: "#34c759" },
  { id: "workspace", label: "Workspace", icon: FolderOpen, color: "#4285f4" },
  { id: "settings", label: "Settings", icon: Settings, color: "#8e8e93" },
];

const GROUPS = ["Developer", "Research", "Messaging", "Data", "Payments", "Automation"] as const;

function ConnectorSheet({ c, open, onClose }: { c: Connector | null; open: boolean; onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const toast = useRuntime((s) => s.showToast);
  const [v, setV] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (open && c) {
      setV(connValues(settings, c.id));
      setState("idle");
      setMsg("");
    }
  }, [open, c?.id]);

  if (!c) return null;

  const save = () => {
    setSettings((s) => {
      const connectors = { ...s.connectors, [c.id]: v };
      const next: any = { ...s, connectors };
      if (c.id === "exa") next.research = { ...s.research, exaKey: v.key ?? "" };
      if (c.id === "whatsapp") {
        next.whatsapp = {
          ...s.whatsapp,
          token: v.token ?? "",
          phoneNumberId: v.phoneId ?? "",
          phone: v.to || s.whatsapp.phone,
          connected: !!(v.token && v.phoneId),
        };
      }
      if (c.id === "playwright") next.server = { ...s.server, url: v.url || s.server.url };
      return next;
    });
  };

  const test = async () => {
    save();
    if (!c.test) {
      setState("ok");
      setMsg("Saved");
      return;
    }
    setState("testing");
    setMsg("");
    try {
      const out = await c.test(v);
      setState("ok");
      setMsg(out);
      toast(`${c.name} works`);
    } catch (e: any) {
      const m = String(e?.message ?? e);
      setState("fail");
      setMsg(/Failed to fetch|NetworkError|load failed/i.test(m) ? "Blocked by browser (CORS). Enable local server proxy in Settings." : m.slice(0, 160));
    }
  };

  const clear = () => {
    setSettings((s) => {
      const connectors = { ...s.connectors };
      delete connectors[c.id];
      return { ...s, connectors };
    });
    setV({});
    setState("idle");
    setMsg("");
    toast(`${c.name} disconnected`);
  };

  return (
    <Sheet open={open} onClose={onClose} title={c.name}>
      <div className="px-4 pb-10">
        <div className="mb-4 flex flex-col items-center pt-1 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-[18px] text-[17px] font-black text-white shadow-lg" style={{ background: c.color }}>
            {c.glyph}
          </span>
          <div className="mt-3 max-w-sm text-[14px] text-label2">{c.blurb}</div>
        </div>
        <Group header={`${c.name} settings`} footer="Stored only on this device.">
          {c.fields.map((f) => (
            <Field key={f.key} label={f.label}>
              <input
                type={f.secret ? "password" : "text"}
                value={v[f.key] ?? ""}
                placeholder={f.placeholder}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => {
                  setState("idle");
                  setV((x) => ({ ...x, [f.key]: e.target.value }));
                }}
                className={cn(inputCls, "font-mono text-[14px]")}
              />
            </Field>
          ))}
        </Group>
        {msg && (
          <div className={cn("mb-4 flex items-start gap-1.5 rounded-[12px] p-3 text-[13px]", state === "ok" ? "bg-[#34c759]/12 text-[#248a3d]" : "bg-[#ff3b30]/10 text-[#ff3b30]")}>
            {state === "ok" ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <XCircle size={14} className="mt-0.5 shrink-0" />}
            <span className="break-words">{msg}</span>
          </div>
        )}
        <div className="flex gap-2">
          <button onClick={test} disabled={state === "testing"} className="press flex flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#007aff] py-3.5 text-[16px] font-semibold text-white disabled:opacity-50">
            {state === "testing" ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {state === "testing" ? "Testing…" : "Save & test"}
          </button>
          {connReady(settings, c.id) && (
            <button onClick={clear} className="press rounded-[14px] bg-fill px-4 text-[#ff3b30]">
              <Trash2 size={17} />
            </button>
          )}
        </div>
        <a href={c.docs} target="_blank" rel="noreferrer" className="press mt-2 flex items-center justify-center gap-1.5 rounded-[14px] bg-grouped py-3 text-[14.5px] font-semibold text-[#007aff]">
          <ExternalLink size={15} /> Documentation
        </a>
      </div>
    </Sheet>
  );
}

export default function ProfileView({
  initialTab = "overview",
  onBackToChat,
  onSelectBot,
}: {
  initialTab?: ProfileTab;
  onBackToChat?: () => void;
  onSelectBot?: (id: string) => void;
}) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const bots = useStore((s) => s.bots);
  const threads = useStore((s) => s.threads);
  const sessions = useStore((s) => s.sessions);
  const clearSessions = useStore((s) => s.clearSessions);
  const events = useStore((s) => s.events) ?? [];
  const updateBot = useStore((s) => s.updateBot);
  const docsCount = useStore((s) => s.docs.length);
  const aiStatus = useRuntime((s) => s.aiStatus);
  const online = useRuntime((s) => s.serverOnline);
  const toast = useRuntime((s) => s.showToast);
  const { github } = useGitHub();

  const generatedFiles = useMemo(() => {
    const out: { id: string; title: string; link?: string; linkLabel?: string; tool: string; time: number; botName: string }[] = [];
    for (const [bId, msgs] of Object.entries(threads ?? {})) {
      const botName = bots.find((b) => b.id === bId)?.name ?? "Agent";
      for (const m of msgs ?? []) {
        for (const st of m.steps ?? []) {
          if (st.link) {
            out.push({
              id: st.id,
              title: st.detail || st.linkLabel || st.label,
              link: st.link,
              linkLabel: st.linkLabel || st.tool,
              tool: st.tool,
              time: m.time,
              botName,
            });
          }
        }
      }
    }
    return out.sort((a, b) => b.time - a.time);
  }, [threads, bots]);

  const chatHistory = useMemo(() => {
    const out: { id: string; botId: string; botName: string; prompt: string; reply?: string; time: number }[] = [];
    for (const [bId, msgs] of Object.entries(threads ?? {})) {
      const botName = bots.find((b) => b.id === bId)?.name ?? "Agent";
      let pending: any = null;
      for (const m of msgs ?? []) {
        if (m.role === "user") {
          pending = { id: m.id, botId: bId, botName, prompt: m.content, time: m.time };
          out.push(pending);
        } else if (m.role === "assistant" && pending && !pending.reply) {
          pending.reply = m.content.slice(0, 140);
        }
      }
    }
    return out.sort((a, b) => b.time - a.time).slice(0, 80);
  }, [threads, bots]);

  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [ghOpen, setGhOpen] = useState(false);
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [conn, setConn] = useState<Connector | null>(null);
  const [testText, setTestText] = useState("");
  const [listening, setListening] = useState(false);
  const dict = useRef<any>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => () => dict.current?.stop?.(), []);

  const installed = typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone);
  const filteredConnectors = useMemo(() => CONNECTORS.filter((c) => GROUPS.includes(c.group as any)), []);
  const readyCount = filteredConnectors.filter((c) => connReady(settings, c.id)).length;
  const grouped = useMemo(
    () => GROUPS.map((g) => ({ g, list: filteredConnectors.filter((c) => c.group === g) })).filter((x) => x.list.length),
    [filteredConnectors],
  );
  const providers = Object.keys(PROVIDERS) as Provider[];

  const testVoice = () => {
    if (listening) {
      dict.current?.stop?.();
      setListening(false);
      return;
    }
    if (!voiceSupported()) {
      toast("Voice input needs Chrome, Edge, Safari 16+ or the installed app");
      return;
    }
    setTestText("");
    dict.current = createDictation({
      lang: settings.voice.lang,
      punctuate: settings.voice.punctuate,
      getBase: () => "",
      onText: (t) => setTestText(t),
      onState: (s) => setListening(s === "listening"),
      onError: (m) => toast(m),
    });
    dict.current.start();
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Unified Profile Section Bar (all former sidebar pages live here) */}
      <div className="lg-bar pt-safe shrink-0 border-b border-sep px-3 py-2.5 md:px-5">
        <div className="flex items-center gap-2">
          {onBackToChat && (
            <button
              onClick={onBackToChat}
              className="press lg-pill flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold"
            >
              <ArrowLeft size={14} /> Chat
            </button>
          )}
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            {PROFILE_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "press relative flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
                    active ? "text-white" : "bg-fill/70 text-label2 hover:text-label",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="profile-tab-pill"
                      transition={{ type: "spring", stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[#007aff] shadow-[0_4px_14px_rgba(0,122,255,.32)]"
                    />
                  )}
                  <t.icon size={13.5} className="relative z-10" />
                  <span className="relative z-10">{t.label}</span>
                  {t.id === "brain" && docsCount > 0 && (
                    <span className={cn("relative z-10 rounded-full px-1.5 text-[10.5px]", active ? "bg-white/25 text-white" : "bg-fill2 text-label2")}>
                      {docsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Profile Sub-view */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, x: 14, scale: 0.992 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -10, scale: 0.992 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="h-full w-full"
          >
        {tab === "history" && (
          <div className="h-full overflow-y-auto px-4 pt-4 pb-12 md:px-7">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-[22px] font-extrabold tracking-tight">History</h2>
                <p className="text-[13px] text-label2">All visited portals and chat activity</p>
              </div>
              {sessions.length > 0 && (
                <button
                  onClick={() => {
                    if (confirm("Clear browser history?")) clearSessions();
                  }}
                  className="press lg-pill rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold text-[#ff3b30]"
                >
                  Clear portals
                </button>
              )}
            </div>

            {sessions.length > 0 && (
              <div className="mb-6">
                <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-label3">
                  Browser Sessions · {sessions.length}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {sessions.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        useRuntime.getState().set({
                          browser: {
                            botId: s.botId,
                            botName: bots.find((b) => b.id === s.botId)?.name ?? "Browser",
                            url: s.url,
                            title: s.title,
                            screenshot: s.screenshot,
                            label: s.title,
                            loading: false,
                          },
                          computerFull: true,
                          rightTab: "computer",
                        });
                      }}
                      className="spring lg-panel flex items-center gap-3 rounded-[18px] p-3 text-left"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#007aff]/12 text-[#007aff]">
                        <Globe size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-semibold">{s.title || s.url}</div>
                        <div className="truncate text-[11.5px] text-label2">
                          {s.url.replace(/^https?:\/\//, "")} ·{" "}
                          {new Date(s.time).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                        </div>
                      </div>
                      <ExternalLink size={14} className="shrink-0 text-label3" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-label3">
              Chat History · {chatHistory.length}
            </div>
            <div className="space-y-2">
              {chatHistory.length === 0 ? (
                <div className="lg-panel rounded-[20px] py-12 text-center text-[14px] text-label2">
                  No activity yet
                </div>
              ) : (
                chatHistory.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => onSelectBot?.(h.botId)}
                    className="press lg-panel flex w-full flex-col gap-1 rounded-[18px] p-3.5 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#007aff]/12 px-2 py-0.5 text-[11px] font-semibold text-[#007aff]">
                        {h.botName}
                      </span>
                      <span className="text-[11px] text-label3">
                        {new Date(h.time).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </span>
                    </div>
                    <div className="truncate text-[14px] font-semibold">{h.prompt}</div>
                    {h.reply && <div className="line-clamp-2 text-[12.5px] text-label2">{h.reply.replace(/[#*`]/g, "")}</div>}
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {tab === "files" && (
          <div className="h-full overflow-y-auto px-4 pt-4 pb-12 md:px-7">
            <div className="mb-4">
              <h2 className="font-display text-[22px] font-extrabold tracking-tight">Files</h2>
              <p className="text-[13px] text-label2">PDFs, generated documents, and saved links</p>
            </div>
            {generatedFiles.length === 0 && (settings.artifacts ?? []).length === 0 ? (
              <div className="lg-panel rounded-[20px] py-16 text-center text-[14px] text-label2">
                No generated files yet
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {generatedFiles.map((f) => (
                  <a
                    key={f.id}
                    href={f.link}
                    target="_blank"
                    rel="noreferrer"
                    download={f.tool === "pdf" ? f.title : undefined}
                    className="spring lg-panel flex items-center gap-3 rounded-[18px] p-3.5"
                  >
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-white",
                        f.tool === "pdf" ? "bg-[#ff3b30]" : "bg-[#34c759]",
                      )}
                    >
                      {f.tool === "pdf" ? <FileDown size={18} /> : <MessageCircle size={18} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold">{f.title}</div>
                      <div className="truncate text-[12px] text-label2">
                        {f.botName} · {f.linkLabel} ·{" "}
                        {new Date(f.time).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </div>
                    </div>
                    <ExternalLink size={14} className="shrink-0 text-label3" />
                  </a>
                ))}
                {(settings.artifacts ?? []).map((a: any) => (
                  <div key={a.id} className="lg-panel flex items-center gap-3 rounded-[18px] p-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#5e5ce6] text-white">
                      <FolderOpen size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold">{a.title}</div>
                      <div className="text-[12px] uppercase text-label2">{a.kind}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "intake" && <VisaIntakeView onOpenVisaChat={() => onSelectBot?.("visa")} />}
        {tab === "analytics" && <AnalyticsView />}
        {tab === "skills" && <SkillsEditor />}
        {tab === "browser" && <BrowserView onOpenBot={() => onBackToChat?.()} />}
        {tab === "brain" && <BrainView />}
        {tab === "automations" && <AutomationsView />}
        {tab === "routines" && <RoutinesView />}
        {tab === "connections" && <ConnectionsView onOpenProfile={() => setTab("overview")} />}
        {tab === "workspace" && <WorkspaceView />}
        {tab === "settings" && <SettingsView />}

        {tab === "overview" && (
          <div className="h-full overflow-y-auto pb-12">
            {/* Premium Apple iOS Liquid Glass Profile Hero */}
            <div className="relative mx-4 mt-4 mb-6 overflow-hidden rounded-[28px] border border-[var(--glass-border)] bg-gradient-to-br from-[#0a84ff]/15 via-[#5e5ce6]/10 to-[#bf5af2]/15 p-5 shadow-[0_18px_48px_rgba(0,0,0,.08)] backdrop-blur-2xl md:mx-7 md:p-6">
              <div className="pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full bg-[#5e5ce6]/25 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-16 -left-12 h-44 w-44 rounded-full bg-[#0a84ff]/25 blur-3xl" />
              <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[24px] bg-gradient-to-br from-[#0a84ff] via-[#5e5ce6] to-[#bf5af2] text-[28px] font-bold text-white shadow-[0_12px_28px_rgba(94,92,230,.38)] ring-2 ring-white/50">
                  {(settings.userName || "U").slice(0, 1).toUpperCase()}
                  <span className="absolute -right-1 -bottom-1 h-4 w-4 rounded-full border-2 border-[var(--surface)] bg-[#34c759]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={settings.userName}
                      onChange={(e) => setSettings((s) => ({ ...s, userName: e.target.value }))}
                      className="font-display min-w-0 flex-1 bg-transparent text-[26px] font-extrabold tracking-tight outline-none"
                    />
                    <span className="rounded-full bg-[#34c759]/15 px-2.5 py-0.5 text-[11.5px] font-semibold text-[#1d7a36] dark:text-[#30d158]">
                      {installed ? "App" : "Live"} · {online ? "Localhost" : "Cloud"}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[13.5px] text-label2">
                    VisaHOBe Hub · Skills, Analytics & Models
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => setTab("intake")}
                      className="press flex h-9 items-center gap-1.5 rounded-full bg-[#007aff] px-4 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(0,122,255,.32)]"
                    >
                      <FileSearch size={14} /> Analyze Visa Case
                    </button>
                    <button
                      onClick={() => setTab("skills")}
                      className="press lg-pill flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold"
                    >
                      <Code2 size={14} className="text-[#5e5ce6]" /> Edit SKILL.md
                    </button>
                    <button
                      onClick={() => setTab("analytics")}
                      className="press lg-pill flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold"
                    >
                      <BarChart3 size={14} className="text-[#34c759]" /> Weekly Analytics
                    </button>
                    <PWAInstallButton />
                  </div>
                </div>
              </div>

              <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ["AI Agents", String(bots.length)],
                  ["Weekly Runs", String(events.filter((e) => e.kind === "start" && e.time > Date.now() - 7 * 86400 * 1000).length)],
                  ["Brain Docs", `${docsCount}`],
                  ["GitHub Repo", github.repo ? github.repo.split("/")[1] : "Ready"],
                ].map(([l, val]) => (
                  <div key={l} className="rounded-[16px] border border-white/20 bg-[var(--surface)]/65 px-3.5 py-2.5 backdrop-blur-md">
                    <div className="truncate text-[18px] font-bold tracking-tight">{val}</div>
                    <div className="text-[11.5px] font-medium text-label2">{l}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick launch grid for all moved sidebar sections */}
            <div className="mx-4 mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 md:mx-7">
              {PROFILE_TABS.filter((t) => t.id !== "overview").map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className="press lg-panel flex items-center gap-2.5 rounded-[18px] p-3 text-left hover:-translate-y-0.5"
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-white shadow-sm"
                    style={{ background: `linear-gradient(160deg, ${t.color}cc, ${t.color})` }}
                  >
                    <t.icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold">{t.label}</div>
                    <div className="truncate text-[11.5px] text-label2">Open</div>
                  </div>
                </button>
              ))}
            </div>

            {/* Free Built-in Models */}
            <div className="px-4 md:px-7">
              <Group header="Active free AI models" footer="No client API key inputs. All supported models run cleanly through the server AI Gateway.">
                {providers.map((p) => {
                  const ready = p === "gemini" ? !!aiStatus?.gemini : true;
                  return (
                    <div key={p} className="flex items-center gap-3 px-4 py-3">
                      <span
                        className="flex h-[32px] w-[32px] items-center justify-center rounded-[9px] text-[13px] font-bold text-white"
                        style={{ background: PROVIDERS[p].color }}
                      >
                        {PROVIDERS[p].label[0]}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-semibold">{PROVIDERS[p].label}</div>
                        <div className="truncate text-[12px] text-label2">{PROVIDERS[p].desc}</div>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                          ready ? "bg-[#34c759]/15 text-[#248a3d] dark:text-[#30d158]" : "bg-[#ff9500]/15 text-[#ff9500]",
                        )}
                      >
                        {ready ? "Ready" : "Add Secret"}
                      </span>
                    </div>
                  );
                })}
              </Group>
            </div>

            <GitHubCard onOpen={() => setGhOpen(true)} />

            <div className="px-4 md:px-7">
              <Group header="Plugins, MCP & cloud">
                <Row icon={<Plug size={17} />} iconBg="#5e5ce6" title="Plugins & MCP bridge" subtitle="Click-to-copy config & Cloud browser" onClick={() => setToolsOpen(true)} chevron />
                <Row icon={<Smartphone size={17} />} iconBg="#007aff" title="Install app" subtitle="Add VisaHOBe to your home screen" onClick={() => setToolsOpen(true)} chevron />
              </Group>

              <Group header="Messaging channels">
                {(["telegram", "whatsapp", "imessage"] as const).map((id) => {
                  const info = CHANNEL_INFO[id];
                  const I = id === "telegram" ? Send : id === "whatsapp" ? MessageCircle : Smartphone;
                  const on = channelReady(settings, id);
                  return (
                    <Row
                      key={id}
                      icon={<I size={17} />}
                      iconBg={info.color}
                      title={info.name}
                      subtitle={on ? "Connected · tap to manage" : info.blurb}
                      right={<span className={on ? "text-[13px] font-semibold text-[#34c759]" : "text-[13px] text-label2"}>{on ? "On" : "Connect"}</span>}
                      onClick={() => setChannelsOpen(true)}
                      chevron
                    />
                  );
                })}
              </Group>
            </div>

            {/* Connectors */}
            <div className="mb-2 flex items-center px-4 md:px-7">
              <span className="flex-1 text-[13px] uppercase tracking-[-0.01em] text-label2">Connectors · {readyCount} connected</span>
              <Plug size={14} className="text-label3" />
            </div>
            <div className="mb-7 space-y-5 px-4 md:px-7">
              {grouped.map(({ g, list }) => (
                <div key={g}>
                  <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-label3">{g}</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {list.map((c) => {
                      const ready = connReady(settings, c.id);
                      return (
                        <button key={c.id} onClick={() => setConn(c)} className="press lg-panel relative flex items-center gap-2.5 rounded-[16px] p-3 text-left hover:-translate-y-0.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-[11px] font-black text-white" style={{ background: c.color }}>
                            {c.glyph}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13.5px] font-semibold">{c.name}</div>
                            <div className="truncate text-[11.5px] text-label2">{ready ? "Connected" : "Not connected"}</div>
                          </div>
                          <span className={cn("absolute top-2 right-2 h-2 w-2 rounded-full", ready ? "bg-[#34c759] shadow-[0_0_6px_#34c759]" : "bg-label3/40")} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Skills & Voice */}
            <div className="px-4 md:px-7">
              <Group header="Agent skills">
                {SKILLS.filter((k) => !k.needsGemini).map((k) => {
                  const bot = bots[0];
                  const on = bot && k.tool ? (bot.tools ?? []).includes(k.tool as any) : false;
                  return (
                    <Row
                      key={k.id}
                      icon={<span className="text-[11px] font-bold text-white">{k.glyph}</span>}
                      iconBg={k.color}
                      title={k.name}
                      subtitle={k.group}
                      right={
                        <Toggle
                          on={on}
                          onChange={(v) => {
                            if (!bot || !k.tool) return;
                            const set = new Set<string>(bot.tools ?? []);
                            if (v) set.add(k.tool as string);
                            else set.delete(k.tool as string);
                            updateBot(bot.id, { tools: Array.from(set) as any });
                          }}
                        />
                      }
                    />
                  );
                })}
              </Group>

              <Group header="Voice input">
                <div className="px-4 py-3">
                  <div className="mb-2 text-[15px]">Dictation language</div>
                  <Segmented
                    value={settings.voice.lang}
                    onChange={(v) => setSettings((s) => ({ ...s, voice: { ...s.voice, lang: v } }))}
                    options={[
                      { value: "bn-BD", label: "বাংলা" },
                      { value: "en-US", label: "English" },
                      { value: "auto", label: "Auto" },
                    ]}
                  />
                </div>
                <Row
                  icon={<Mic size={17} />}
                  iconBg={listening ? "#ff3b30" : "#34c759"}
                  title={listening ? "Listening…" : "Test the microphone"}
                  subtitle={voiceSupported() ? `Recogniser: ${pickLang(settings.voice.lang)}` : "Not supported in this browser"}
                  onClick={testVoice}
                  chevron
                />
                {testText && (
                  <div className="px-4 pb-3">
                    <div className="rounded-[12px] bg-fill p-3 text-[14.5px] leading-relaxed">{testText}</div>
                  </div>
                )}
              </Group>

              <div className="flex items-center justify-center gap-1.5 pb-4 text-[12px] text-label3">
                <Sparkles size={11} /> VisaHOBe · Liquid Glass · PTE. LTD.
              </div>
            </div>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </div>

      <Sheet open={channelsOpen} onClose={() => setChannelsOpen(false)} title="Channels" size="md">
        <ChannelsView />
      </Sheet>
      <Sheet open={toolsOpen} onClose={() => setToolsOpen(false)} title="Plugins, MCP & Cloud" size="full">
        <PluginsView />
      </Sheet>
      <ConnectorSheet c={conn} open={!!conn} onClose={() => setConn(null)} />
      <GitHubPanel open={ghOpen} onClose={() => setGhOpen(false)} />
    </div>
  );
}
