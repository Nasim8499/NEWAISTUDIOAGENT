// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { useStore, useRuntime, PRIMARY_BOT_ID } from "./lib/store";
import { checkServer, runBot } from "./lib/agent";
import { runFlow } from "./lib/flows";
import Sidebar, { type Section, type ProfileTab } from "./components/Sidebar";
import ChatView from "./components/ChatView";
import ComputerPanel from "./components/ComputerPanel";
import BotEditor from "./components/BotEditor";
import ProfileView from "./components/ProfileView";
import { OfflineIndicator } from "./components/PWAInstall";
import { cn } from "./utils/cn";

const useWidth = () => {
  const [w, setW] = useState(window.innerWidth);
  useEffect(() => {
    const r = () => setW(window.innerWidth);
    window.addEventListener("resize", r);
    return () => window.removeEventListener("resize", r);
  }, []);
  return w;
};

export default function App() {
  const bots = useStore((s) => s.bots);
  const theme = useStore((s) => s.settings.theme);
  const live = useRuntime((s) => s.live);
  const browser = useRuntime((s) => s.browser);
  const drawer = useRuntime((s) => s.drawer);
  const rightOpen = useRuntime((s) => s.rightOpen);
  const computerFull = useRuntime((s) => s.computerFull);
  const toast = useRuntime((s) => s.toast);
  const setRT = useRuntime((s) => s.set);
  const width = useWidth();
  const wide = width >= 768;
  const xl = width >= 1180;

  const [section, setSection] = useState<Section>("agents");
  const [profileTab, setProfileTab] = useState<ProfileTab>("overview");
  const [activeId, setActiveId] = useState<string | null>(() => useStore.getState().bots[0]?.id ?? PRIMARY_BOT_ID);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("ns-collapsed") === "1");
  const [editor, setEditor] = useState<{ open: boolean; id: string | null }>({ open: false, id: null });
  const autoTurn = useRef<string | null>(null);

  useEffect(() => {
    localStorage.setItem("ns-collapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  useEffect(() => {
    if (!activeId || !bots.find((b) => b.id === activeId)) {
      setActiveId(bots[0]?.id ?? PRIMARY_BOT_ID);
    }
  }, [bots, activeId]);

  // Browser opens on demand only (country card, Browser button, or portal command in chat)

  // Theme
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#060608" : "#eef1f8");
  }, [theme]);

  // Auto-open the on-demand zoom-in browser preview when the agent browses a portal
  useEffect(() => {
    const turn = activeId ? live[activeId] : null;
    if (browser && turn && browser.botId === activeId && autoTurn.current !== turn) {
      autoTurn.current = turn;
      setRT({ computerFull: true, rightTab: "computer" });
    }
  }, [browser?.url, browser?.botId, activeId, live, setRT]);

  // Health check for server AI + localhost Playwright
  useEffect(() => {
    checkServer();
    const t = setInterval(checkServer, 20000);
    return () => clearInterval(t);
  }, []);

  // Schedulers: routines + flows
  useEffect(() => {
    const tick = () => {
      const { routines, updateRoutine, bots, flows } = useStore.getState();
      const now = Date.now();
      const R = useRuntime.getState();
      for (const r of routines) {
        if (!r.enabled || !bots.find((b) => b.id === r.botId) || R.live[r.botId]) continue;
        if (now >= (r.lastRun ?? 0) + r.everyMinutes * 60000) {
          updateRoutine(r.id, { lastRun: now });
          runBot(r.botId, r.prompt, { routine: r.name });
        }
      }
      for (const f of flows) {
        if (f.trigger !== "schedule" || !f.enabled || R.flowRuns[f.id]?.running) continue;
        if (now >= (f.lastRun ?? 0) + f.everyMinutes * 60000) runFlow(f.id);
      }
    };
    const t = setInterval(tick, 20000);
    tick();
    return () => clearInterval(t);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === "b") {
        e.preventDefault();
        setCollapsed((c) => !c);
      }
      if (e.key === ".") {
        e.preventDefault();
        setRT({ rightOpen: !useRuntime.getState().rightOpen });
      }
      if (e.key === "j") {
        e.preventDefault();
        useStore.getState().setSettings((s) => ({ ...s, theme: s.theme === "dark" ? "light" : "dark" }));
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [setRT]);

  const selectBot = (id: string) => {
    setActiveId(id);
    setSection("agents");
  };

  const openProfileTab = (tab: ProfileTab = "connections") => {
    setProfileTab(tab);
    setSection("profile");
    setRT({ drawer: false });
  };

  const showRight = section === "agents" && !!activeId && rightOpen && !computerFull;

  const sidebar = (mobile = false) => (
    <Sidebar
      section={section}
      setSection={(s) => {
        if (s === "profile") setProfileTab("overview");
        setSection(s);
      }}
      onOpenProfileTab={openProfileTab}
      activeId={activeId}
      onSelectBot={selectBot}
      onNewBot={() => setEditor({ open: true, id: null })}
      collapsed={collapsed}
      setCollapsed={setCollapsed}
      mobile={mobile}
    />
  );

  // Native finger-sliding gestures for sidebar & live browser (mobile/tablet)
  const touchStart = useRef<{ x: number; y: number; t: number } | null>(null);
  const [dragX, setDragX] = useState(0);
  const [swiping, setSwiping] = useState<"open" | "close" | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    if (wide || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (drawer) {
      touchStart.current = { x: t.clientX, y: t.clientY, t: Date.now() };
      setSwiping("close");
    } else if (t.clientX < 42) {
      touchStart.current = { x: t.clientX, y: t.clientY, t: Date.now() };
      setSwiping("open");
    } else if (t.clientX > width - 36 && section === "agents" && activeId && !computerFull) {
      touchStart.current = { x: t.clientX, y: t.clientY, t: Date.now() };
      setSwiping(null);
    } else {
      touchStart.current = null;
      setSwiping(null);
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!touchStart.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStart.current.x;
    const dy = e.touches[0].clientY - touchStart.current.y;
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dx) < 20) return;
    if (swiping === "open" && dx > 0) setDragX(Math.min(dx, 296));
    if (swiping === "close" && dx < 0) setDragX(Math.max(dx, -296));
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart.current) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStart.current.x;
    const dx = endX - touchStart.current.x;
    const dy = Math.abs((e.changedTouches[0]?.clientY ?? touchStart.current.y) - touchStart.current.y);
    if (dy < 80) {
      if (swiping === "open" && dx > 64) {
        setRT({ drawer: true });
      } else if (swiping === "close" && dx < -64) {
        setRT({ drawer: false });
      } else if (!swiping && touchStart.current.x > width - 36 && dx < -72 && section === "agents" && activeId) {
        setRT({ computerFull: true, rightTab: "computer" });
      }
    }
    touchStart.current = null;
    setSwiping(null);
    setDragX(0);
  };

  return (
    <div
      className="app-bg relative flex h-dvh w-full overflow-hidden md:gap-2.5 md:p-2.5"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {/* Ambient liquid Gemini aura blobs (theme preserved) */}
      <div className="blob top-[-12%] left-[-6%] h-[48vh] w-[48vh] bg-[#7aa8ff]" />
      <div className="blob right-[-8%] bottom-[-14%] h-[52vh] w-[52vh] bg-[#ff9ec7]" style={{ animationDelay: "-6s" }} />
      <div className="blob top-[28%] left-[42%] h-[38vh] w-[38vh] bg-[#8ef0cf]" style={{ animationDelay: "-12s" }} />
      <div className="blob top-[55%] left-[8%] h-[32vh] w-[32vh] bg-[#b2a4ff]" style={{ animationDelay: "-16s" }} />

      {wide && sidebar()}

      {!wide && (drawer || (swiping === "open" && dragX > 10)) && (
        <div className="fixed inset-0 z-[55]">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-[3px] transition-opacity duration-200"
            style={{
              opacity: drawer
                ? Math.max(0.1, 1 + dragX / 296)
                : Math.min(1, dragX / 240),
            }}
            onClick={() => setRT({ drawer: false })}
          />
          <div
            className={cn(
              "absolute inset-y-0 left-0",
              !swiping && "transition-transform duration-300 ease-[cubic-bezier(.22,1.12,.28,1)]",
            )}
            style={{
              transform: drawer
                ? `translate3d(${Math.min(0, dragX)}px, 0, 0)`
                : `translate3d(${Math.min(0, dragX - 296)}px, 0, 0)`,
            }}
          >
            {sidebar(true)}
          </div>
        </div>
      )}

      <main key={section} className="lg-card fade-in relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden md:rounded-[26px]">
        {section === "profile" ? (
          <ProfileView
            initialTab={profileTab}
            onBackToChat={() => setSection("agents")}
            onSelectBot={selectBot}
          />
        ) : activeId ? (
          <ChatView
            key={activeId}
            botId={activeId}
            onEdit={() => setEditor({ open: true, id: activeId })}
            onOpenKeys={() => openProfileTab("connections")}
          />
        ) : null}
      </main>

      {/* On-demand zoom-in live browser overlay (full mobile cover on phone, sleek glass card on desktop) */}
      {(computerFull || (showRight && activeId)) && activeId && (
        <div className="fade-in fixed inset-0 z-[75] flex items-center justify-center bg-black/28 backdrop-blur-md md:p-6">
          <div
            className="absolute inset-0"
            onClick={() => setRT({ computerFull: false, rightOpen: false })}
          />
          <div className="browser-zoom-in lg-card relative z-10 flex h-full w-full flex-col overflow-hidden md:h-[min(86vh,820px)] md:max-w-[1080px] md:rounded-[28px]">
            <ComputerPanel
              botId={activeId}
              onClose={() => setRT({ computerFull: false, rightOpen: false })}
              fullscreen
            />
          </div>
        </div>
      )}

      <BotEditor botId={editor.id} open={editor.open} onClose={() => setEditor({ open: false, id: null })} onCreated={selectBot} />

      <OfflineIndicator />

      {toast && (
        <div className="toast-in lg-pill fixed top-[calc(env(safe-area-inset-top)+14px)] left-1/2 z-[80] rounded-full px-4 py-2.5 text-[14px] font-semibold">
          {toast}
        </div>
      )}
    </div>
  );
}
