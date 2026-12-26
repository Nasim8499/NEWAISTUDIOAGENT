// @ts-nocheck
import { memo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ChevronRight, Globe, Search, MousePointerClick, Keyboard, FileText, MessageCircle, Brain, Users, Check, Loader2, Copy, FileDown, FileType2, RotateCcw, Volume2, Play, KeyRound, AlertTriangle, Paperclip, ExternalLink, Sparkles, Image as ImageIcon, Layers, Eye } from "lucide-react";
import type { Bot, Message, Step } from "../lib/store";
import { useRuntime, PROVIDERS } from "../lib/store";
import { resolveApproval, visibleText } from "../lib/agent";
import { pdfFromMarkdown, docFromMarkdown } from "../lib/pdf";
import type { PdfPreviewPayload } from "./PdfPreviewSheet";
import BotAvatar from "./BotAvatar";
import { cn } from "../utils/cn";

const ICON: Record<string, typeof Globe> = { search: Search, browse: Globe, click: MousePointerClick, type: Keyboard, pdf: FileText, image: ImageIcon, whatsapp: MessageCircle, remember: Brain, ask_bot: Users };
const fmtTime = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function StepRow({
  s,
  bot,
  fallbackMarkdown,
  onPdfPreview,
  onArtifact,
  onToast,
}: {
  s: Step;
  bot: Bot;
  fallbackMarkdown?: string;
  onPdfPreview?: (p: PdfPreviewPayload) => void;
  onArtifact?: (a: { title: string; content: string; kind: "markdown" | "image" }) => void;
  onToast?: (t: string) => void;
}) {
  const I = ICON[s.tool] ?? Sparkles;
  const openShot = () => s.screenshot && useRuntime.getState().set({ browser: { botId: bot.id, botName: bot.name, url: s.url ?? "", screenshot: s.screenshot, label: s.label, loading: false }, browserMin: false, computerFull: true, rightTab: "computer" });
  return (
    <div className="fade-up py-1.5">
      {s.note && <div className="mb-1 text-[13.5px] italic text-label2">{s.note}</div>}
      <div className="flex items-center gap-2.5">
        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", s.status === "error" ? "bg-[#ff3b30]/10 text-[#ff3b30]" : "bg-[#007aff]/10 text-[#007aff]")}><I size={14} /></span>
        <div className="min-w-0 flex-1">
          <div className={cn("truncate text-[14px]", s.status === "running" ? "shimmer-text font-medium" : "text-label")}>{s.label}</div>
          {s.detail && <div className="truncate text-[12.5px] text-label2">{s.detail}</div>}
        </div>
        {s.status === "running" && <Loader2 size={15} className="animate-spin text-label2" />}
        {s.status === "done" && <Check size={15} className="text-[#34c759]" strokeWidth={2.6} />}
        {s.status === "error" && <AlertTriangle size={15} className="text-[#ff3b30]" />}
        {s.status === "denied" && <span className="text-[12px] text-label2">Denied</span>}
      </div>
      {s.status === "approval" && (
        <div className="pop mt-2 ml-9 rounded-2xl border border-[#ff9500]/30 bg-[#ff9500]/10 p-3">
          <div className="text-[14px] font-semibold text-label">Allow {bot.name} to {s.label.toLowerCase()}?</div>
          {s.detail && <div className="mt-0.5 text-[13px] text-label2">{s.detail}</div>}
          <div className="mt-2.5 flex gap-2">
            <button onClick={() => resolveApproval(s.id, true)} className="press rounded-full bg-[#007aff] px-4 py-1.5 text-[14px] font-semibold text-white">Allow</button>
            <button onClick={() => resolveApproval(s.id, false)} className="press rounded-full bg-fill px-4 py-1.5 text-[14px] font-semibold text-label">Deny</button>
          </div>
        </div>
      )}
      {s.screenshot && s.tool === "image" && (
        <div className="lg-panel mt-2 ml-0 w-full overflow-hidden rounded-[18px] sm:ml-9 sm:max-w-[420px]">
          <img
            src={s.screenshot}
            alt={s.detail || "Generated visual"}
            className="w-full object-cover"
          />
        </div>
      )}
      {s.screenshot && s.tool !== "image" && (
        <button
          onClick={openShot}
          className="spring lg-panel group mt-2 ml-0 block w-full overflow-hidden rounded-[18px] text-left sm:ml-9 sm:w-[min(390px,calc(100%-36px))] sm:rounded-[20px]"
        >
          <div className="flex h-8 items-center gap-1.5 border-b border-sep/60 bg-fill/45 px-2.5 text-[11px] text-label2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#34c759]" />
            <Globe size={11} className="shrink-0 text-[#007aff]" />
            <span className="min-w-0 flex-1 truncate font-medium">
              {(() => {
                try {
                  return new URL(s.url ?? "").hostname;
                } catch {
                  return s.url || "Live preview";
                }
              })()}
            </span>
            <span className="shrink-0 rounded-full bg-[#007aff]/12 px-2 py-0.5 text-[10px] font-semibold text-[#007aff]">
              Tap to zoom
            </span>
          </div>
          <div className="relative overflow-hidden bg-white">
            <img
              src={s.screenshot}
              alt={s.detail || s.url || "Browser preview"}
              loading="lazy"
              className="aspect-[16/10] w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
              onError={(e) => ((e.target as HTMLImageElement).style.opacity = "0")}
            />
          </div>
        </button>
      )}
      {s.tool === "pdf" && s.status === "done" && (
        <div className="lg-panel mt-2 ml-0 overflow-hidden rounded-[18px] sm:ml-9 sm:max-w-[400px]">
          <button
            type="button"
            onClick={() => {
              const md = s.markdown || fallbackMarkdown || "";
              const title = s.detail || s.label.replace(/^Generated PDF\s*·\s*/i, "") || "VisaHOBe PDF Pack";
              onPdfPreview?.({ title, markdown: md });
            }}
            className="press flex w-full items-center gap-3 p-3 text-left"
          >
            <span className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff3b30] to-[#ff6961] text-[10px] font-black tracking-wide text-white shadow-[0_6px_14px_rgba(255,59,48,.28)]">
              PDF
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-bold text-label">
                {s.detail || s.label.replace(/^Generated PDF\s*·\s*/i, "") || "VisaHOBe Document"}
              </div>
              <div className="mt-0.5 text-[11px] text-label2">
                {Math.max(1, Math.ceil((s.markdown || fallbackMarkdown || "").length / 2600))} page(s) · Tap to preview
              </div>
            </div>
            <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[#0a84ff] px-2.5 text-[11px] font-semibold text-white">
              <Eye size={11.5} /> View
            </span>
          </button>
          <div className="flex items-center gap-1.5 border-t border-sep/45 bg-fill/30 px-3 py-2">
            <button
              type="button"
              onClick={() => {
                const md = s.markdown || fallbackMarkdown || "";
                const title = s.detail || "VisaHOBe Report";
                pdfFromMarkdown(title, md);
                onToast?.("PDF ডাউনলোড হয়েছে");
              }}
              className="press inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-full bg-fill/80 text-[11px] font-semibold text-label hover:text-[#0a84ff]"
            >
              <FileDown size={11.5} /> Download PDF
            </button>
            <button
              type="button"
              onClick={() => {
                const md = s.markdown || fallbackMarkdown || "";
                const title = s.detail || "VisaHOBe Report";
                docFromMarkdown(title, md);
                onToast?.("DOC ডাউনলোড হয়েছে");
              }}
              className="press inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-full bg-[#5e5ce6]/12 text-[11px] font-semibold text-[#5e5ce6]"
            >
              <FileType2 size={11.5} /> Word DOC
            </button>
          </div>
        </div>
      )}
      {s.tool === "document" && s.status === "done" && (
        <div className="lg-panel mt-2 ml-0 overflow-hidden rounded-[18px] sm:ml-9 sm:max-w-[400px]">
          <button
            type="button"
            onClick={() => {
              const md = s.markdown || fallbackMarkdown || "";
              const title = s.detail?.replace(/^(create|update)\s*·\s*/i, "") || "VisaHOBe Document";
              onArtifact?.({ title, content: md, kind: "markdown" });
            }}
            className="press flex w-full items-center gap-3 p-3 text-left"
          >
            <span className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563eb] to-[#4f46e5] text-[10px] font-black tracking-wide text-white shadow-[0_6px_14px_rgba(37,99,235,.26)]">
              DOC
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-bold text-label">
                {s.detail?.replace(/^(create|update)\s*·\s*/i, "") || "VisaHOBe Document"}
              </div>
              <div className="mt-0.5 text-[11px] text-label2">
                Editable document · Tap to open in Artifact
              </div>
            </div>
            <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[#2563eb] px-2.5 text-[11px] font-semibold text-white">
              <Layers size={11.5} /> Open
            </span>
          </button>
          <div className="flex items-center gap-1.5 border-t border-sep/45 bg-fill/30 px-3 py-2">
            <button
              type="button"
              onClick={() => {
                const md = s.markdown || fallbackMarkdown || "";
                const title = s.detail?.replace(/^(create|update)\s*·\s*/i, "") || "VisaHOBe Document";
                docFromMarkdown(title, md);
                onToast?.("DOC ডাউনলোড হয়েছে");
              }}
              className="press inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-full bg-[#5e5ce6]/12 text-[11px] font-semibold text-[#5e5ce6]"
            >
              <FileType2 size={11.5} /> Word DOC
            </button>
            <button
              type="button"
              onClick={() => {
                const md = s.markdown || fallbackMarkdown || "";
                const title = s.detail?.replace(/^(create|update)\s*·\s*/i, "") || "VisaHOBe Document";
                onPdfPreview?.({ title, markdown: md });
              }}
              className="press inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-full bg-fill/80 text-[11px] font-semibold text-label hover:text-[#0a84ff]"
            >
              <Eye size={11.5} /> Preview PDF
            </button>
          </div>
        </div>
      )}
      {(s.tool === "webpage" || s.tool === "slides" || s.tool === "hyperapp") && s.status === "done" && (
        <div className="lg-panel mt-2 ml-0 overflow-hidden rounded-[18px] sm:ml-9 sm:max-w-[400px]">
          <div className="flex items-center gap-3 p-3">
            <span className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5e5ce6] to-[#bf5af2] text-white shadow-[0_6px_14px_rgba(94,92,230,.28)]">
              <Layers size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-bold text-label">
                {s.detail || "VisaHOBe Artifact"}
              </div>
              <div className="mt-0.5 text-[11px] capitalize text-label2">
                {s.tool} artifact · Ready
              </div>
            </div>
            {s.markdown && onArtifact ? (
              <button
                type="button"
                onClick={() =>
                  onArtifact({
                    title: s.detail || "VisaHOBe Artifact",
                    content: s.markdown || fallbackMarkdown || "",
                    kind: "markdown",
                  })
                }
                className="press inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[#5e5ce6] px-2.5 text-[11px] font-semibold text-white"
              >
                <Eye size={11.5} /> View
              </button>
            ) : s.link ? (
              <a
                href={s.link}
                target="_blank"
                rel="noreferrer"
                className="press inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[#5e5ce6] px-2.5 text-[11px] font-semibold text-white"
              >
                <ExternalLink size={11.5} /> Open
              </a>
            ) : null}
          </div>
        </div>
      )}
      {s.link && s.tool !== "pdf" && s.tool !== "document" && s.tool !== "webpage" && s.tool !== "slides" && s.tool !== "hyperapp" && (
        <a href={s.link} target={s.tool === "image" ? undefined : "_blank"} rel="noreferrer" download={s.tool === "image" ? s.detail : undefined}
          className={cn("press mt-2 ml-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold sm:ml-9", s.tool === "whatsapp" ? "bg-[#25d366] text-white" : "bg-[#007aff]/12 text-[#007aff]")}>
          {s.tool === "whatsapp" ? <MessageCircle size={13} /> : <FileDown size={13} />} {s.linkLabel}
        </a>
      )}
    </div>
  );
}

function animateInline(children: React.ReactNode): React.ReactNode {
  if (typeof children === "string") {
    return children.split(/(\s+)/).map((tok, i) =>
      tok && !/^\s+$/.test(tok) ? (
        <span key={i} className="word-write">
          {tok}
        </span>
      ) : (
        tok
      ),
    );
  }
  if (Array.isArray(children)) {
    return children.map((ch, idx) =>
      typeof ch === "string" ? <span key={`s-${idx}`}>{animateInline(ch)}</span> : ch,
    );
  }
  return children;
}

function Markdown({ text, onPreview, live = false }: { text: string; onPreview: (html: string) => void; live?: boolean }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node, ...p }) => <a {...p} target="_blank" rel="noreferrer" />,
          p: ({ node, children, ...p }) => <p {...p}>{live ? animateInline(children) : children}</p>,
          li: ({ node, children, ...p }) => <li {...p}>{live ? animateInline(children) : children}</li>,
          table: ({ node, ...p }) => (
            <div className="md-table-card">
              <table {...p} />
            </div>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, ...rest }) => {
            const lang = /language-(\w+)/.exec(className || "")?.[1];
            const code = String(children).replace(/\n$/, "");
            if (!lang && !code.includes("\n")) return <code {...rest}>{children}</code>;
            return (
              <div className="my-3 overflow-hidden rounded-[16px] border border-sep/70 bg-grouped">
                <div className="flex items-center gap-2 border-b border-sep/60 bg-surface/85 px-3 py-1.5 text-[12px] text-label2">
                  <span className="font-semibold uppercase tracking-wide">{lang ?? "code"}</span>
                  <div className="flex-1" />
                  {(lang === "html" || /^<!doctype html/i.test(code)) && (
                    <button onClick={() => onPreview(code)} className="press flex items-center gap-1 rounded-full bg-[#34c759] px-2.5 py-0.5 text-[12px] font-semibold text-white"><Play size={11} fill="currentColor" /> Run app</button>
                  )}
                  <button onClick={() => navigator.clipboard.writeText(code)} className="press flex items-center gap-1 rounded-full px-2 py-0.5 hover:bg-fill"><Copy size={11} /> Copy</button>
                </div>
                <pre className="!m-0 !rounded-none !border-0 max-h-[360px] overflow-auto"><code>{code}</code></pre>
              </div>
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function MessageItem({ m, bot, live, onPreview, onPdfPreview, onArtifact, onOpenKeys, onRetry, onToast }: {
  m: Message; bot: Bot; live: boolean; onPreview: (html: string) => void; onPdfPreview?: (p: PdfPreviewPayload) => void; onArtifact?: (a: { title: string; content: string; kind: "markdown" | "image" }) => void; onOpenKeys: () => void; onRetry: () => void; onToast: (t: string) => void;
}) {
  const [stepsOpen, setStepsOpen] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  if (m.role === "note")
    return (
      <div className="flex items-center gap-3 py-1 text-[12px] text-label2">
        <div className="h-px flex-1 bg-fill" /><span className="max-w-[70%] truncate">{m.content}</span><div className="h-px flex-1 bg-fill" />
      </div>
    );

  if (m.role === "user")
    return (
      <div className="msg-enter flex flex-col items-end gap-1.5">
        {m.attachments && m.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5">
            {m.attachments.map((a, idx) => (
              <div key={`${a.name}-${idx}`} className="lg-pill flex items-center gap-2 rounded-2xl px-2.5 py-1.5 text-[12.5px]">
                {a.kind === "image" && a.previewUrl ? (
                  <img src={a.previewUrl} alt={a.name} className="h-9 w-9 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#007aff]/12 text-[#007aff]">
                    <Paperclip size={13} />
                  </span>
                )}
                <div className="min-w-0">
                  <div className="max-w-[180px] truncate font-semibold">{a.name}</div>
                  <div className="text-[10.5px] uppercase text-label2">
                    {a.kind || "file"} · {Math.max(1, Math.ceil(a.size / 1024))} KB
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="user-bubble max-w-[85%] whitespace-pre-wrap break-words rounded-[22px] rounded-br-[8px] px-4 py-2.5 text-[13.75px] leading-[1.58] sm:max-w-[78%] sm:text-[14.25px]">
          {m.content}
        </div>
        <span className="pr-1.5 text-[10.5px] tabular-nums text-label3">{fmtTime(m.time)}</span>
      </div>
    );

  const text = visibleText(m.content);
  const steps = m.steps ?? [];
  const running = steps.some((s) => s.status === "running");
  const errKey = m.error?.startsWith("NO_KEY:") ? (m.error.split(":")[1] as keyof typeof PROVIDERS) : null;
  const errNet = m.error?.startsWith("NETWORK:") ? (m.error.split(":")[1] as keyof typeof PROVIDERS) : null;

  const speak = () => {
    if (speaking) {
      speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const clean = text
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#*`>|_[\]()~-]/g, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 4200);
    if (!clean) return;
    const isBn = /[\u0980-\u09FF]/.test(clean);
    const u = new SpeechSynthesisUtterance(clean);
    const voices = speechSynthesis.getVoices?.() ?? [];
    if (isBn) {
      u.lang = "bn-BD";
      const bnVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith("bn-bd")) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("bn"));
      if (bnVoice) u.voice = bnVoice;
      u.rate = 0.96;
    } else {
      u.lang = "en-US";
      const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (enVoice) u.voice = enVoice;
      u.rate = 1;
    }
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };
  const shareWa = () => window.open(`https://wa.me/?text=${encodeURIComponent(`${bot.name}:\n\n${text}`.slice(0, 3500))}`, "_blank");

  return (
    <div className="msg-enter group flex items-start gap-3 sm:gap-3.5">
      <div className="hidden shrink-0 pt-0.5 sm:block">
        <BotAvatar shape={bot.shape} color={bot.color} status={live ? "working" : "idle"} size={28} ring />
      </div>
      <div className="min-w-0 flex-1">
        {/* Airy Gemini-style reply block */}
        <div className={cn("reply-flow", live && "reply-flow-live")}>
          <div className="mb-2.5 flex items-center gap-2">
            <span className="shrink-0 sm:hidden">
              <BotAvatar shape={bot.shape} color={bot.color} status={live ? "working" : "idle"} size={22} ring={false} />
            </span>
            <span className="text-[13px] font-semibold tracking-[-0.01em] text-label">{bot.name}</span>
            {live && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f0fe] px-2 py-0.5 text-[10.5px] font-medium text-[#1a56db] dark:bg-[#1a73e8]/22 dark:text-[#8ab4f8]">
                <span className="gemini-orb h-1.5 w-1.5 rounded-full" />
                Writing
              </span>
            )}
            <span className="ml-auto text-[11px] tabular-nums text-label3">{fmtTime(m.time)}</span>
          </div>

          {steps.length > 0 && (
            <div className="relative z-10 mb-2.5">
              <button
                onClick={() => setStepsOpen(!stepsOpen)}
                className="press inline-flex items-center gap-1.5 rounded-full bg-black/[0.035] px-2.5 py-1 text-[11.5px] text-label2 transition-colors hover:bg-black/[0.06] dark:bg-white/[0.06]"
              >
                <span className="font-medium">{running ? "Working · running" : "Sources & Files"}</span>
                <span className="rounded-full bg-black/[0.05] px-1.5 py-0.2 text-[10px] font-medium tabular-nums text-label2 dark:bg-white/[0.1]">
                  {steps.length}
                </span>
                <ChevronRight size={12.5} className={cn("text-label3 transition-transform", stepsOpen && "rotate-90")} />
              </button>
              {stepsOpen && (
                <div className="pb-1">
                  {steps.map((s) => (
                    <StepRow
                      key={s.id}
                      s={s}
                      bot={bot}
                      fallbackMarkdown={text}
                      onPdfPreview={onPdfPreview}
                      onArtifact={onArtifact}
                      onToast={onToast}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {text ? (
            <div className={cn("relative z-10", live && "gemini-stream")}>
              <Markdown text={text} onPreview={onPreview} live={live} />
            </div>
          ) : live && !running ? (
            <div className="relative z-10 flex items-center gap-2 py-2">
              <span className="gemini-orb h-3.5 w-3.5 rounded-full" />
              <span className="h-[16px] w-[3.5px] animate-pulse rounded-full bg-gradient-to-b from-[#0a84ff] via-[#5e5ce6] to-[#bf5af2]" />
            </div>
          ) : null}

          {errKey && (
            <div className="pop relative z-10 mt-2 flex items-center gap-3 rounded-2xl bg-fill/60 p-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ff9500]/12 text-[#ff9500]"><KeyRound size={16} /></span>
              <div className="min-w-0 flex-1"><div className="text-[13px] font-semibold">{PROVIDERS[errKey]?.label ?? "Provider"} needs a server secret</div><div className="text-[11.5px] text-label2">Add it in Settings → Secrets, or switch model.</div></div>
              <button onClick={onOpenKeys} className="press rounded-full bg-[#007aff] px-3 py-1 text-[12px] font-semibold text-white">Models</button>
            </div>
          )}
          {errNet && (
            <div className="pop relative z-10 mt-2 rounded-2xl bg-fill/60 p-3 text-[12.5px]">
              <div className="mb-1 flex items-center gap-2 font-semibold text-[#ff3b30]"><AlertTriangle size={14} /> Provider unreachable</div>
              <div className="text-label2">Could not reach {PROVIDERS[errNet]?.label ?? "the model"} right now. Retry or switch engine.</div>
              <div className="mt-2 flex gap-2">
                <button onClick={onRetry} className="press rounded-full bg-[#007aff] px-3 py-1 text-[12px] font-semibold text-white">Retry</button>
                <button onClick={onOpenKeys} className="press rounded-full bg-fill px-3 py-1 text-[12px] font-semibold">Models</button>
              </div>
            </div>
          )}
          {m.error && !errKey && !errNet && (
            <div className="pop relative z-10 mt-2 flex items-start gap-2 rounded-2xl bg-[#ff3b30]/[0.08] p-3 text-[12.5px] text-[#c4271d]"><AlertTriangle size={14} className="mt-0.5 shrink-0" /><span className="break-words">{m.error}</span></div>
          )}

          {!live && (text || m.error) && (
            <div className="relative z-10 mt-4 flex flex-wrap items-center gap-1.5 pt-1">
              {text && <ActionBtn title="Copy" label="Copy" onClick={() => { navigator.clipboard.writeText(text); onToast("Copied"); }}><Copy size={12} /></ActionBtn>}
              {text && <ActionBtn title="Share to WhatsApp" label="Share" onClick={shareWa}><MessageCircle size={12} /></ActionBtn>}
              {text && <ActionBtn title="Read aloud" label={speaking ? "Stop" : "Voice"} onClick={speak}><Volume2 size={12} className={speaking ? "text-[#007aff]" : ""} /></ActionBtn>}
              <ActionBtn title="Retry" onClick={onRetry}><RotateCcw size={12} /></ActionBtn>
              {steps.find((s) => s.url) && <ActionBtn title="Open page" onClick={() => window.open(steps.filter((s) => s.url).pop()!.url, "_blank")}><ExternalLink size={12} /></ActionBtn>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ActionBtn({ children, onClick, title, label }: { children: React.ReactNode; onClick: () => void; title: string; label?: string }) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={cn(
        "press inline-flex h-7 items-center justify-center gap-1.5 rounded-full border border-black/[0.05] bg-white/75 text-[11.5px] font-medium text-label2 transition-colors hover:border-[#1a73e8]/25 hover:bg-[#e8f0fe]/70 hover:text-[#1a56db] dark:border-white/[0.08] dark:bg-white/[0.06] dark:hover:bg-[#1a73e8]/20 dark:hover:text-[#8ab4f8]",
        label ? "px-2.5" : "w-7",
      )}
    >
      {children}
      {label && <span>{label}</span>}
    </button>
  );
}

export default memo(MessageItem);
