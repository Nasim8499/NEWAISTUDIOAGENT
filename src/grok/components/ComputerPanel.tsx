// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import {
  X,
  Lock,
  Loader2,
  ExternalLink,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  AlertTriangle,
  Check,
  Globe,
  Smartphone,
  Monitor,
} from "lucide-react";
import { useStore, useRuntime, type BrowserProfile } from "../lib/store";
import { quickBrowse, takeover } from "../lib/agent";
import BotAvatar from "./BotAvatar";
import { Sheet } from "./ui";
import { cn } from "../utils/cn";

/** Real, live, interactive Chromium browser powered by server-side Playwright with true Mobile & Desktop viewports. */
export function LiveScreen({
  botId,
  interactive = false,
  fill = false,
  bare = false,
}: {
  botId?: string;
  interactive?: boolean;
  fill?: boolean;
  bare?: boolean;
}) {
  const b = useRuntime((s) => s.browser);
  const live = useRuntime((s) => s.live);
  const browserMobile = useRuntime((s) => s.browserMobile);
  const setRT = useRuntime((s) => s.set);
  const activeProfileId = useStore((s) => s.settings.activeBrowserProfileId) || "au";
  const [addr, setAddr] = useState("");
  const [bootError, setBootError] = useState<string | null>(null);
  const [booting, setBooting] = useState(false);
  const [ripple, setRipple] = useState<{ x: number; y: number; k: number } | null>(null);
  const bootingRef = useRef(false);

  const cur = b && (!botId || !b.botId || b.botId === botId) ? b : b;
  const running = botId ? !!live[botId] : false;

  useEffect(() => {
    setAddr(cur?.url && cur.url !== "about:blank" ? cur.url : "");
  }, [cur?.url]);

  // Immediately launch/attach the real Chromium session in active profile + viewport mode
  useEffect(() => {
    let cancelled = false;
    const ensureLive = async (action: "start" | "screenshot") => {
      if (action === "start" && bootingRef.current) return;
      if (action === "start") {
        bootingRef.current = true;
        setBooting(true);
        setBootError(null);
      }
      try {
        const res = await fetch("/api/chromium", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            profileId: activeProfileId,
            mobile: browserMobile,
          }),
        });
        const j = await res.json();
        if (cancelled) return;
        if (!res.ok || j.error) {
          if (action === "start") setBootError(j.error || "Could not start Chromium");
          return;
        }
        setRT({
          browser: {
            botId: botId || "nspace",
            botName: "Chromium",
            url: j.url || "",
            title: j.title || "",
            screenshot: j.screenshot,
            label: running ? "Agent active" : "Live",
            loading: false,
          },
        });
      } catch (err: any) {
        if (!cancelled && action === "start") {
          setBootError(String(err?.message || "Connection lost"));
        }
      } finally {
        if (action === "start") {
          bootingRef.current = false;
          if (!cancelled) setBooting(false);
        }
      }
    };

    ensureLive("start");
    const interval = setInterval(() => ensureLive("screenshot"), running ? 1100 : 2800);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeProfileId, browserMobile, botId, running, setRT]);

  let host = cur?.url ?? "";
  try {
    host = new URL(host).hostname;
  } catch {
    // keep raw
  }

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || !cur?.screenshot) return;
    const img = e.currentTarget.querySelector("img");
    const rect = img ? img.getBoundingClientRect() : e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const wrapRect = e.currentTarget.getBoundingClientRect();
    setRipple({
      x: (e.clientX - wrapRect.left) / wrapRect.width,
      y: (e.clientY - wrapRect.top) / wrapRect.height,
      k: Date.now(),
    });
    takeover("mouse", { x, y });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!interactive || !cur?.screenshot) return;
    if (Math.abs(e.deltaY) > 12) {
      takeover("scroll", { dy: Math.round(e.deltaY * 1.4) });
    }
  };

  const navigate = (raw: string) => {
    const v = raw.trim();
    if (!v) return;
    const isUrl = /^https?:\/\//i.test(v) || /^[a-z0-9-]+\.[a-z]{2,}/i.test(v);
    const target = isUrl
      ? /^https?:\/\//i.test(v)
        ? v
        : `https://${v}`
      : `https://www.google.com/search?q=${encodeURIComponent(v)}`;
    quickBrowse(target, botId);
  };

  const switchViewport = (nextMobile: boolean) => {
    if (nextMobile === browserMobile) return;
    const currentUrl = cur?.url && /^https?:\/\//i.test(cur.url) ? cur.url : "https://www.google.com";
    setRT({ browserMobile: nextMobile });
    setTimeout(() => {
      quickBrowse(currentUrl, botId);
    }, 60);
  };

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden bg-surface",
        bare ? "h-full border-0 shadow-none" : "rounded-[22px] border border-sep shadow-[0_12px_36px_rgba(0,0,0,.09)]",
        fill && "h-full",
      )}
    >
      {/* Slim unified iOS 26 Liquid Glass address bar + Mobile/Desktop switch */}
      <div className="lg-bar flex h-11 shrink-0 items-center gap-1 px-2 md:gap-1.5 md:px-2.5">
        <button
          type="button"
          onClick={() => takeover("back")}
          title="Back"
          className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-fill hover:text-label"
        >
          <ArrowLeft size={14} />
        </button>
        <button
          type="button"
          onClick={() => takeover("forward")}
          title="Forward"
          className="press hidden h-7 w-7 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-fill hover:text-label sm:flex"
        >
          <ArrowRight size={14} />
        </button>
        <button
          type="button"
          onClick={() => takeover("reload")}
          title="Reload"
          className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-fill hover:text-label"
        >
          <RotateCw size={13} className={cn(cur?.loading && "animate-spin text-[#007aff]")} />
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate(addr);
          }}
          className="mx-0.5 flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-full bg-fill/75 px-3 text-[12.5px] ring-1 ring-inset ring-[var(--sep)]/50 transition-all focus-within:bg-surface focus-within:ring-[#007aff]/50"
        >
          {cur?.loading || booting ? (
            <Loader2 size={12} className="shrink-0 animate-spin text-[#007aff]" />
          ) : (
            <Lock size={11} className="shrink-0 text-[#34c759]" />
          )}
          <input
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            placeholder="Search Google or enter URL"
            autoCapitalize="off"
            autoCorrect="off"
            className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-label3"
          />
        </form>
        <div className="flex shrink-0 items-center rounded-full bg-fill/75 p-0.5">
          <button
            type="button"
            onClick={() => switchViewport(true)}
            title="Mobile Chrome view"
            className={cn(
              "press flex h-6 w-6 items-center justify-center rounded-full transition-all",
              browserMobile ? "bg-surface text-[#007aff] shadow-sm" : "text-label3 hover:text-label",
            )}
          >
            <Smartphone size={12.5} />
          </button>
          <button
            type="button"
            onClick={() => switchViewport(false)}
            title="Desktop Chrome view"
            className={cn(
              "press flex h-6 w-6 items-center justify-center rounded-full transition-all",
              !browserMobile ? "bg-surface text-[#007aff] shadow-sm" : "text-label3 hover:text-label",
            )}
          >
            <Monitor size={12.5} />
          </button>
        </div>
        {cur?.url && /^https?:\/\//i.test(cur.url) && (
          <a
            href={cur.url}
            target="_blank"
            rel="noreferrer"
            className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-fill hover:text-label"
            aria-label="Open in new tab"
          >
            <ExternalLink size={13.5} />
          </a>
        )}
      </div>

      {/* Real live Chromium viewport — authentic Mobile frame or full Desktop frame */}
      <div
        onClick={handleClick}
        onWheel={handleWheel}
        className={cn(
          "relative flex items-center justify-center overflow-auto",
          browserMobile ? "bg-[var(--grouped)]/60 p-0 md:p-4" : "bg-white",
          fill ? "min-h-0 flex-1" : "aspect-[16/10]",
          interactive && cur?.screenshot && "cursor-pointer",
        )}
      >
        {cur?.screenshot ? (
          browserMobile ? (
            <div className="relative h-full w-full overflow-hidden bg-white md:h-full md:max-w-[420px] md:rounded-[28px] md:border md:border-sep md:shadow-[0_20px_50px_rgba(0,0,0,.18)]">
              <img
                src={cur.screenshot}
                alt={cur.title || host || "Mobile Browser"}
                draggable={false}
                className="h-full w-full select-none object-contain object-top"
              />
            </div>
          ) : (
            <img
              src={cur.screenshot}
              alt={cur.title || host || "Live Browser"}
              draggable={false}
              className="h-full w-full select-none object-contain object-top"
            />
          )
        ) : bootError ? (
          <div className="flex flex-col items-center gap-2.5 px-6 text-center text-label2">
            <AlertTriangle size={22} className="text-[#ff9500]" />
            <div className="text-[13px] font-medium">{bootError}</div>
            <button
              onClick={() => navigate("https://www.google.com")}
              className="press mt-1 rounded-full bg-[#007aff] px-4 py-1.5 text-[12.5px] font-semibold text-white"
            >
              Open Google
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-label2">
            <span className="gemini-orb h-7 w-7 rounded-full" />
          </div>
        )}
        {ripple && (
          <span
            key={ripple.k}
            className="click-ripple"
            style={{ left: `${ripple.x * 100}%`, top: `${ripple.y * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}

/** Compact 2-column grid of the 8 operating countries matching the iOS 26 Liquid Glass palette. */
export function CountryCardsGrid({
  botId,
  onSelect,
}: {
  botId?: string;
  onSelect?: (country: BrowserProfile) => void;
}) {
  const browserProfiles = useStore((s) => s.settings.browserProfiles) ?? [];
  const activeProfileId = useStore((s) => s.settings.activeBrowserProfileId) || "au";
  const setSettings = useStore((s) => s.setSettings);

  return (
    <div className="grid grid-cols-2 gap-2.5">
      {browserProfiles.map((p) => {
        const selected = p.id === activeProfileId;
        const domain = p.portalUrl.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setSettings((s) => ({ ...s, activeBrowserProfileId: p.id }));
              quickBrowse(p.portalUrl, botId);
              onSelect?.(p);
            }}
            className={cn(
              "spring lg-panel flex items-center gap-2.5 rounded-[18px] p-2.5 text-left transition-all",
              selected && "ring-2 ring-[#007aff]/45",
            )}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-fill/75 text-[19px] leading-none shadow-[inset_0_1.5px_0_rgba(255,255,255,.6)]">
              {p.flag || <Globe size={16} className="text-[#007aff]" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="font-display truncate text-[13px] font-bold tracking-tight text-label">
                  {p.name}
                </span>
                {selected && <Check size={12.5} className="shrink-0 text-[#007aff]" strokeWidth={3} />}
              </div>
              <div className="truncate text-[10.5px] font-medium text-label2">{domain}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

/** Compact scrollable single-row Country Card Widget strip for quick 1-tap portal switching inside the browser. */
export function CountryCardWidget({
  botId,
  onSelect,
}: {
  botId?: string;
  onSelect?: (country: BrowserProfile) => void;
}) {
  const browserProfiles = useStore((s) => s.settings.browserProfiles) ?? [];
  const activeProfileId = useStore((s) => s.settings.activeBrowserProfileId) || "au";
  const setSettings = useStore((s) => s.setSettings);

  return (
    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3 py-2">
      {browserProfiles.map((p) => {
        const selected = p.id === activeProfileId;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setSettings((s) => ({ ...s, activeBrowserProfileId: p.id }));
              quickBrowse(p.portalUrl, botId);
              onSelect?.(p);
            }}
            className={cn(
              "press lg-pill flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-all",
              selected
                ? "bg-[#007aff] text-white shadow-[0_4px_14px_rgba(0,122,255,.32)]"
                : "text-label",
            )}
          >
            <span className="text-[13px] leading-none">{p.flag || "🌐"}</span>
            <span className="whitespace-nowrap">{p.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function ComputerPanel({
  botId,
  onClose,
  fullscreen = false,
}: {
  botId: string;
  onClose: () => void;
  fullscreen?: boolean;
}) {
  const bot = useStore((s) => s.bots.find((b) => b.id === botId));
  const liveId = useRuntime((s) => s.live[botId]);
  const browserProfiles = useStore((s) => s.settings.browserProfiles) ?? [];
  const activeProfileId = useStore((s) => s.settings.activeBrowserProfileId) || "au";
  const [countriesOpen, setCountriesOpen] = useState(false);

  const activeProfile: BrowserProfile | undefined =
    browserProfiles.find((p) => p.id === activeProfileId) ?? browserProfiles[0];

  if (!bot) return null;

  return (
    <aside
      className={cn(
        "flex h-full w-full flex-col overflow-hidden",
        fullscreen ? "fs-safe bg-transparent" : "lg-card md:rounded-[26px]",
      )}
    >
      {/* Unified iOS 26 Liquid Glass header matching app palette */}
      <div className="lg-bar shrink-0">
        {fullscreen && <div className="mx-auto mt-2 h-[4px] w-10 rounded-full bg-fill2 md:hidden" />}
        <div className="flex h-[54px] items-center gap-2 px-3.5 md:px-4">
          <BotAvatar
            shape={bot.shape}
            color={bot.color}
            status={liveId ? "working" : "idle"}
            size={28}
            ring={false}
          />
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-[14.5px] font-bold text-label">
              {bot.main ? "VisaHOBe Browser" : bot.name}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCountriesOpen(true)}
            className="press lg-pill flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-label"
          >
            <span className="text-[14px] leading-none">{activeProfile?.flag || "🌐"}</span>
            <span className="max-w-[90px] truncate">{activeProfile?.name || "Countries"}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close browser"
            className={cn(
              "press flex h-8 items-center justify-center rounded-full",
              fullscreen
                ? "gap-1 bg-[#007aff] px-3 text-[12.5px] font-semibold text-white shadow-[0_4px_14px_rgba(0,122,255,.32)]"
                : "w-8 bg-fill text-label2 hover:text-label",
            )}
          >
            {fullscreen ? (
              <>
                <Check size={13} strokeWidth={3} />
                Done
              </>
            ) : (
              <X size={15} />
            )}
          </button>
        </div>

        {/* New Country Card Widget strip for instant 1-tap switching */}
        <div className="border-t border-sep/60">
          <CountryCardWidget botId={botId} />
        </div>
      </div>

      {/* Live interactive viewport fills full height cleanly */}
      <div className="min-h-0 flex-1">
        <LiveScreen botId={botId} interactive fill bare />
      </div>

      {/* 8 Operating Countries — sleek compact 2-column grid */}
      <Sheet open={countriesOpen} onClose={() => setCountriesOpen(false)} title="Operating Countries">
        <div className="px-4 pt-1 pb-8">
          <CountryCardsGrid
            botId={botId}
            onSelect={() => setCountriesOpen(false)}
          />
        </div>
      </Sheet>
    </aside>
  );
}
