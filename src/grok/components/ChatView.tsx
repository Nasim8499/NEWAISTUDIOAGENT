// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Mic,
  Paperclip,
  Square,
  SlidersHorizontal,
  X,
  Trash2,
  ChevronDown,
  Smartphone,
  Monitor,
  Tablet,
  RefreshCw,
  Download,
  Loader2,
  PanelRight,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  Upload,
  Globe,
  CornerDownRight,
  Pencil,
  Sparkles,
  Layers,
  Wand2,
  FileDown,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useStore, useRuntime, PROVIDERS, type Provider } from "../lib/store";
import { runBot, stopBot, visibleText } from "../lib/agent";
import BotAvatar, { StatusDot } from "./BotAvatar";
import MessageItem from "./MessageItem";
import { CountryCardsGrid } from "./ComputerPanel";
import ImageStudioSheet from "./ImageStudioSheet";
import ArtifactsSheet, { type ActiveArtifact } from "./ArtifactsSheet";
import PdfPreviewSheet, { type PdfPreviewPayload } from "./PdfPreviewSheet";
import { Sheet, MenuButton } from "./ui";
import { createDictation, voiceSupported, pickLang, parseVoiceCommand } from "../lib/voice";
import { cn } from "../utils/cn";

type AttachedDoc = {
  name: string;
  size: number;
  text: string;
  kind: "text" | "pdf" | "image" | "doc" | "file";
  previewUrl?: string;
  mimeType?: string;
};

function readImageDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(file);
  });
}

function attachIcon(kind: AttachedDoc["kind"]) {
  if (kind === "image") return ImageIcon;
  if (kind === "pdf" || kind === "doc") return FileText;
  if (kind === "text") return FileSpreadsheet;
  return Paperclip;
}

export default function ChatView({
  botId,
  onEdit,
  onOpenKeys,
}: {
  botId: string;
  onEdit: () => void;
  onOpenKeys: () => void;
}) {
  const bot = useStore((s) => s.bots.find((b) => b.id === botId));
  const thread = useStore((s) => s.threads[botId]) ?? [];
  const lang = useStore((s) => s.settings.language);
  const updateBot = useStore((s) => s.updateBot);
  const clearThread = useStore((s) => s.clearThread);
  const aiStatus = useRuntime((s) => s.aiStatus);
  const liveId = useRuntime((s) => s.live[botId]);
  const computerFull = useRuntime((s) => s.computerFull);
  const setRT = useRuntime((s) => s.set);
  const showToast = useRuntime((s) => s.showToast);

  const [input, setInput] = useState("");
  const [files, setFiles] = useState<AttachedDoc[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [listening, setListening] = useState(false);
  const [voicePreview, setVoicePreview] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [device, setDevice] = useState<"phone" | "tablet" | "desktop">("desktop");
  const [modelOpen, setModelOpen] = useState(false);
  const [countriesOpen, setCountriesOpen] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [sugOpen, setSugOpen] = useState(false);
  const [editImgIdx, setEditImgIdx] = useState<number | null>(null);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<ActiveArtifact | null>(null);
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewPayload | null>(null);
  const [pKey, setPKey] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const dictation = useRef<any>(null);
  const inputRef = useRef("");
  const stick = useRef(true);
  const scrollRaf = useRef<number | null>(null);

  useEffect(() => {
    inputRef.current = input;
  }, [input]);

  const scrollToBottom = (smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  };

  useEffect(() => {
    (window as any).__activeBot = botId;
    updateBot(botId, { unread: 0 });
    stick.current = true;
    setShowScrollBtn(false);
    setSugOpen(false);
    if (dictation.current?.listening?.()) {
      dictation.current.stop();
      setListening(false);
      setVoicePreview("");
    }
    return () => {
      if ((window as any).__activeBot === botId) (window as any).__activeBot = null;
    };
  }, [botId]);

  useEffect(() => {
    if (!stick.current) return;
    if (scrollRaf.current) window.cancelAnimationFrame(scrollRaf.current);
    scrollRaf.current = window.requestAnimationFrame(() => {
      scrollRaf.current = null;
      const el = scrollRef.current;
      if (!el || !stick.current) return;
      const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (dist > 4) {
        // Gentle lerp while streaming so scrolling stays buttery without jarring jumps
        el.scrollTop += dist > 260 ? dist * 0.55 : dist;
      }
    });
    return () => {
      if (scrollRaf.current) {
        window.cancelAnimationFrame(scrollRaf.current);
        scrollRaf.current = null;
      }
    };
  }, [thread, botId]);

  useEffect(() => {
    const ta = taRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
      if (listening) ta.scrollTop = ta.scrollHeight;
    }
  }, [input, listening]);

  useEffect(() => () => dictation.current?.stop?.(), []);

  if (!bot) return null;

  const busy = !!liveId;
  const providerReady = bot.provider === "gemini" ? (aiStatus ? !!aiStatus.gemini : true) : true;
  const liveMsg = busy ? thread.find((m) => m.id === liveId) : null;
  const liveStep = liveMsg?.steps?.slice().reverse().find((s) => s.status === "running" || s.status === "approval");
  const liveLabel = liveStep
    ? liveStep.label
    : liveMsg?.content
      ? lang === "bn"
        ? "লিখছে…"
        : "Writing…"
      : lang === "bn"
        ? "প্রস্তুত করছে…"
        : "Preparing…";

  const latestAssistant = [...thread].reverse().find((m) => m.role === "assistant");
  const starterSuggestions =
    lang === "bn"
      ? [
          "৮টি দেশের ওয়ার্ক ভিসার তুলনা দেখাও",
          "আমার ডকুমেন্ট ও স্পন্সর ঝুঁকি যাচাই করো",
          "Australia 482 ভিসার PDF চেকলিস্ট বানাও",
        ]
      : [
          "Compare work visas for all 8 countries",
          "Assess my documents & sponsor risks",
          "Generate Australia 482 PDF checklist",
        ];
  const followUpSuggestions = busy
    ? []
    : latestAssistant?.suggestions?.length
      ? latestAssistant.suggestions.slice(0, 3)
      : starterSuggestions;

  const openAsArtifact = (a: { title: string; content: string; kind: "markdown" | "image" }) => {
    const item: ActiveArtifact = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: a.title,
      content: a.content,
      kind: a.kind,
      createdAt: Date.now(),
    };
    useStore.getState().setSettings((st) => ({
      ...st,
      artifacts: [item, ...(st.artifacts ?? [])].slice(0, 40),
    }));
    setActiveArtifact(item);
    setArtifactsOpen(true);
  };

  const editSuggestion = (promptText: string) => {
    setInput(promptText.trim());
    setTimeout(() => {
      taRef.current?.focus();
    }, 30);
  };

  const sendSuggestion = (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || busy || extracting) return;
    setSugOpen(false);
    setInput(clean);
    stick.current = true;
    navigator.vibrate?.(10);
    setTimeout(() => {
      setInput("");
      runBot(botId, clean);
    }, 90);
  };

  const exportThreadPdf = () => {
    if (!thread.length) {
      showToast(lang === "bn" ? "এক্সপোর্ট করার মতো কোনো চ্যাট নেই" : "No messages to export yet");
      return;
    }
    const nowLabel = new Date().toLocaleString();
    const counts = { GREEN: 0, AMBER: 0, RED: 0 };
    for (const m of thread) {
      if (m.role !== "assistant" || !m.content) continue;
      const hit = m.content.match(/\b(GREEN|AMBER|RED)\b/);
      if (hit && hit[1] in counts) counts[hit[1] as "GREEN" | "AMBER" | "RED"] += 1;
    }
    const hasVerdicts = counts.GREEN + counts.AMBER + counts.RED > 0;
    const headerLines = [
      `# ${bot.name} — Visa Evaluation & Chat Report`,
      "",
      "| Field | Details |",
      "| :--- | :--- |",
      `| **Organization** | VisaHOBe PTE. LTD. |`,
      `| **Agent** | ${bot.name} |`,
      `| **Exported At** | ${nowLabel} |`,
      `| **Total Messages** | ${thread.length} |`,
      ...(hasVerdicts
        ? [`| **Verdict Summary** | GREEN: ${counts.GREEN} · AMBER: ${counts.AMBER} · RED: ${counts.RED} |`]
        : []),
      "",
      "---",
      "",
    ];

    let turn = 0;
    const bodyLines = thread.flatMap((m) => {
      const ts = m.time ? new Date(m.time).toLocaleString() : "";
      if (m.role === "user") {
        turn += 1;
        const attNames = m.attachments?.length
          ? `\n\n> Attached: ${m.attachments.map((a) => a.name).join(", ")}`
          : "";
        return [
          `## ${turn}. Applicant / User Query`,
          ts ? `*${ts}*` : "",
          "",
          (m.content || "").trim() + attNames,
          "",
        ];
      }
      const cleaned = visibleText(m.content || "").trim();
      if (!cleaned) return [];
      return [
        `### ${bot.name} Assessment`,
        ts ? `*${ts}*` : "",
        "",
        cleaned,
        "",
        "---",
        "",
      ];
    });

    const markdown = [...headerLines, ...bodyLines].join("\n").trim();
    const title = `${bot.name} Evaluation Report (${new Date().toISOString().slice(0, 10)})`;
    setPdfPreview({ title, markdown });
    navigator.vibrate?.(10);
  };

  const send = (text = input) => {
    const t = text.trim();
    if ((!t && !files.length) || busy || extracting) return;
    if (dictation.current?.listening?.()) {
      dictation.current.stop();
      setListening(false);
      setVoicePreview("");
    }
    setSugOpen(false);
    setInput("");
    const f = files;
    setFiles([]);
    stick.current = true;
    navigator.vibrate?.(10);
    const defaultPrompt =
      lang === "bn"
        ? `সংযুক্ত ${f.length > 1 ? "ডকুমেন্টগুলো" : "ডকুমেন্টটি"} ভালোভাবে যাচাই করে পূর্ণ অ্যাসেসমেন্ট দিন — মূল তথ্য, ফরেনসিক/অসঙ্গতি চেক, ঝুঁকি ও পরবর্তী করণীয় জানান।`
        : `Please thoroughly assess the attached ${f.length > 1 ? "files" : "file"}: extract key details, verify consistency and red flags, identify any gaps, and provide clear next steps.`;
    runBot(botId, t || defaultPrompt, { attachments: f });
  };

  const retry = () => {
    const u = [...thread].reverse().find((m) => m.role === "user");
    if (u) runBot(botId, u.content);
  };

  const onFiles = async (list: FileList | null) => {
    if (!list || !list.length) return;
    setExtracting(true);
    const out: AttachedDoc[] = [];
    for (const f of Array.from(list)) {
      if (f.size > 15_000_000) {
        showToast(`${f.name} is too large (15 MB max)`);
        continue;
      }
      const lower = f.name.toLowerCase();
      try {
        if (f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) {
          const previewUrl = await readImageDataUrl(f);
          out.push({
            name: f.name,
            size: f.size,
            kind: "image",
            mimeType: f.type || "image/jpeg",
            previewUrl,
            text: `Image attached: ${f.name} (${f.type || "image"}, ${Math.max(1, Math.ceil(f.size / 1024))} KB). Inspect visually if vision is enabled; otherwise request any unclear text/numbers and provide a structured checklist for verifying this document.`,
          });
          continue;
        }

        // Send PDF / DOCX / XLSX / PPTX / text / any document to server extractor
        const fd = new FormData();
        fd.append("file", f);
        const res = await fetch("/api/extract-doc", { method: "POST", body: fd });
        if (res.ok) {
          const data = await res.json();
          out.push({
            name: data.name || f.name,
            size: data.size || f.size,
            kind: data.kind || "file",
            mimeType: data.type || f.type,
            text: String(data.text || ""),
          });
        } else {
          // Graceful client-side fallback for plain text files
          const fallbackText = /^text\/|\.(txt|md|csv|json|html|xml|yml|yaml|js|ts|tsx|py|log)$/i.test(f.type + " " + lower)
            ? await f.text()
            : `File attached: ${f.name} (${Math.max(1, Math.ceil(f.size / 1024))} KB)`;
          out.push({
            name: f.name,
            size: f.size,
            kind: "file",
            mimeType: f.type,
            text: fallbackText.slice(0, 22000),
          });
        }
      } catch {
        showToast(`Could not read ${f.name}`);
      }
    }
    setFiles((p) => [...p, ...out]);
    setExtracting(false);
    if (out.length) {
      showToast(out.length === 1 ? `Ready to assess: ${out[0].name}` : `${out.length} files attached`);
    }
  };

  const onDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current++;
    if (e.dataTransfer?.types?.includes("Files")) setDragging(true);
  };
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };
  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (e.dataTransfer?.files?.length) onFiles(e.dataTransfer.files);
  };

  const startDictation = (langOverride?: "bn-BD" | "en-US" | "auto") => {
    const voiceSettings = useStore.getState().settings.voice;
    dictation.current = createDictation({
      lang: langOverride ?? voiceSettings.lang,
      punctuate: voiceSettings.punctuate,
      getBase: () => inputRef.current,
      onText: (t, final) => {
        const { text, command } = parseVoiceCommand(t);
        setInput(text);
        setVoicePreview(text);
        if (final && command) {
          dictation.current?.stop?.();
          setListening(false);
          if (command === "clear") {
            setInput("");
            setVoicePreview("");
          } else if (text.trim()) {
            setInput("");
            setVoicePreview("");
            navigator.vibrate?.(14);
            runBot(botId, text.trim());
          }
        }
      },
      onState: (st) => setListening(st === "listening"),
      onError: (m) => {
        setListening(false);
        showToast(m);
      },
    });
    dictation.current.start();
  };

  const toggleMic = () => {
    if (listening) {
      dictation.current?.stop?.();
      setListening(false);
      return;
    }
    if (!voiceSupported()) {
      showToast(
        lang === "bn"
          ? "এই ব্রাউজারে ভয়েস সাপোর্ট নেই — Chrome বা ইনস্টল করা অ্যাপে চেষ্টা করুন"
          : "Voice input isn't supported here — use Chrome or the installed app",
      );
      return;
    }
    navigator.vibrate?.(12);
    setVoicePreview("");
    startDictation();
  };

  const switchVoiceLang = () => {
    const cur = pickLang(useStore.getState().settings.voice.lang);
    const next: "bn-BD" | "en-US" = cur.startsWith("bn") ? "en-US" : "bn-BD";
    useStore.getState().setSettings((s) => ({
      ...s,
      voice: { ...s.voice, lang: next },
    }));
    showToast(next === "bn-BD" ? "Voice: বাংলা (bn-BD)" : "Voice: English (en-US)");
    if (listening) {
      dictation.current?.stop?.();
      setTimeout(() => startDictation(next), 120);
    }
  };

  const composerBadgeLabel = bot.main ? "VisaHOBe Agent" : bot.name;
  const deviceW = { phone: 390, tablet: 820, desktop: "100%" }[device];

  return (
    <div
      className="relative flex h-full min-w-0 flex-1 flex-col"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Drag & drop overlay */}
      {dragging && (
        <div className="fade-in pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-[28px] border-2 border-dashed border-[#007aff] bg-[#007aff]/10 backdrop-blur-md">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#007aff] text-white shadow-lg">
            <Upload size={26} />
          </div>
          <div className="font-display mt-3 text-[18px] font-bold text-label">
            Drop any file or document
          </div>
          <div className="mt-0.5 text-[13px] text-label2">
            PDF, image, DOCX, bank statement, refusal letter, text
          </div>
        </div>
      )}

      {/* Native Apple Glossy Header */}
      <header className="lg-bar pt-safe z-10 shrink-0">
        <div className="flex h-[56px] items-center gap-2 px-3 md:h-[62px] md:px-5">
          <MenuButton />
          <button
            onClick={onEdit}
            className="press flex min-w-0 items-center gap-2.5 rounded-2xl px-1.5 py-1 text-left"
          >
            <BotAvatar
              shape={bot.shape}
              color={bot.color}
              status={busy ? "working" : bot.status}
              size={36}
              ring
            />
            <div className="min-w-0">
              <div className="font-display truncate text-[16px] font-bold leading-tight md:text-[17px]">
                {bot.name}
              </div>
              {busy && (
                <div className="flex items-center gap-1.5 text-[11px] text-label2">
                  <StatusDot status="working" />
                  <span className="truncate">{liveLabel}</span>
                </div>
              )}
            </div>
          </button>
          <div className="flex-1" />
          {thread.length > 0 && (
            <button
              onClick={exportThreadPdf}
              title={lang === "bn" ? "চ্যাট PDF এক্সপোর্ট" : "Export chat as PDF"}
              aria-label="Export chat as PDF"
              className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 transition-colors hover:bg-fill hover:text-[#0a84ff]"
            >
              <FileDown size={17} />
            </button>
          )}
          <button
            onClick={() => {
              if (confirm(`Clear chat with ${bot.name}?`)) clearThread(botId);
            }}
            title="Clear chat"
            aria-label="Clear chat"
            className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 transition-colors hover:bg-fill hover:text-[#ff3b30]"
          >
            <Trash2 size={16.5} />
          </button>
          <button
            onClick={onEdit}
            title="Agent settings"
            aria-label="Agent settings"
            className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 transition-colors hover:bg-fill hover:text-label"
          >
            <SlidersHorizontal size={16.5} />
          </button>
          <button
            onClick={() => {
              setActiveArtifact(null);
              setArtifactsOpen(true);
            }}
            title="Artifacts Studio"
            aria-label="Artifacts Studio"
            className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 transition-colors hover:bg-fill hover:text-[#0a84ff]"
          >
            <Layers size={16.5} />
          </button>
          <button
            onClick={() => setCountriesOpen(true)}
            title="Operating Countries"
            aria-label="Operating Countries"
            className="press hidden h-9 w-9 items-center justify-center rounded-full text-label2 transition-colors hover:bg-fill hover:text-[#007aff] sm:flex"
          >
            <Globe size={16.5} />
          </button>
          <button
            onClick={() => setRT({ computerFull: true, rightTab: "computer" })}
            title="Live Browser"
            aria-label="Live Browser"
            className={cn(
              "press relative flex h-9 w-9 items-center justify-center rounded-full transition-all",
              computerFull
                ? "bg-[#007aff] text-white shadow-[0_4px_14px_rgba(0,122,255,.35)]"
                : "lg-pill text-label hover:text-[#007aff]",
            )}
          >
            <Monitor size={16} />
            {busy && (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-[1.5px] border-[var(--surface)] bg-[#34c759]" />
            )}
          </button>
        </div>
      </header>

      {/* Thread */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
          stick.current = dist < 96;
          setShowScrollBtn(dist > 180);
        }}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto w-full max-w-[840px] px-4 pt-5 pb-7 sm:px-7 md:px-10">
          {thread.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-h-[62vh] flex-col items-center justify-center text-center"
            >
              <div className="relative">
                <BotAvatar shape={bot.shape} color={bot.color} status={bot.status} size={96} />
              </div>
              <h1
                className="font-display mt-6 font-bold tracking-tight text-label"
                style={{
                  fontFamily: "Inter, 'Hind Siliguri', sans-serif",
                  fontSize: "26px",
                  lineHeight: "36px",
                  fontWeight: 700,
                }}
              >
                {bot.name}
              </h1>
            </motion.div>
          ) : (
            <div className="space-y-5 sm:space-y-6">
              {thread.map((m) => (
                <MessageItem
                  key={m.id}
                  m={m}
                  bot={bot}
                  live={liveId === m.id}
                  onPreview={setPreview}
                  onPdfPreview={setPdfPreview}
                  onArtifact={openAsArtifact}
                  onOpenKeys={onOpenKeys}
                  onRetry={retry}
                  onToast={showToast}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fixed composer */}
      <div className="pb-safe relative z-10 shrink-0 px-3 pt-1 md:px-10">
        <div className="relative mx-auto w-full max-w-[840px]">
          {showScrollBtn && (
            <button
              type="button"
              onClick={() => {
                stick.current = true;
                setShowScrollBtn(false);
                scrollToBottom(true);
              }}
              title="Jump to latest"
              className="spring lg-pill absolute right-1 -top-12 z-20 flex h-9 w-9 items-center justify-center rounded-full text-label hover:text-[#0a84ff]"
            >
              <ChevronDown size={18} strokeWidth={2.4} />
            </button>
          )}
          {(files.length > 0 || extracting) && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {files.map((f, i) => {
                const Icon = attachIcon(f.kind);
                return (
                  <span
                    key={`${f.name}-${i}`}
                    className="pop lg-pill flex max-w-full items-center gap-2 rounded-[16px] py-1 pr-1.5 pl-2 text-[12.5px]"
                  >
                    {f.kind === "image" && f.previewUrl ? (
                      <img
                        src={f.previewUrl}
                        alt={f.name}
                        className="h-7 w-7 shrink-0 rounded-[8px] object-cover"
                      />
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[#007aff]/12 text-[#007aff]">
                        <Icon size={14} />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block max-w-[140px] truncate font-semibold">{f.name}</span>
                      <span className="block text-[10px] uppercase text-label3">
                        {f.kind} · {Math.max(1, Math.ceil(f.size / 1024))} KB
                      </span>
                    </span>
                    {f.kind === "image" && f.previewUrl && (
                      <button
                        type="button"
                        onClick={() => setEditImgIdx(i)}
                        title="Gemini-style AI Image Editor"
                        className="press inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#0a84ff] to-[#5e5ce6] px-2 text-[10.5px] font-semibold text-white shadow-[0_2px_8px_rgba(10,132,255,.32)]"
                      >
                        <Wand2 size={10} /> এডিট
                      </button>
                    )}
                    <button
                      onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-fill2 text-label2 hover:text-label"
                    >
                      <X size={11} />
                    </button>
                  </span>
                );
              })}
              {extracting && (
                <span className="pop lg-pill flex items-center gap-2 rounded-[16px] px-3 py-2 text-[12.5px] text-label2">
                  <Loader2 size={13} className="animate-spin text-[#007aff]" /> Reading file…
                </span>
              )}
            </div>
          )}

          <AnimatePresence>
            {listening && (
              <motion.div
                key="voice-bar"
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="lg-pill mb-2 flex items-center gap-2 rounded-full py-2 pr-2.5 pl-3"
              >
                <span className="flex h-6 items-end gap-[2px]">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className="voice-bar w-[3px] rounded-full bg-[#ff3b30]"
                      style={{ animationDelay: `${i * 90}ms` }}
                    />
                  ))}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                  {voicePreview || (pickLang(useStore.getState().settings.voice.lang).startsWith("bn") ? "বলুন… বাংলায় লিখে নিচ্ছি" : "Speak now… writing as you talk")}
                </span>
                <button
                  type="button"
                  onClick={switchVoiceLang}
                  title="Switch dictation language (Bengali / English)"
                  className="press shrink-0 rounded-full bg-fill/85 px-2 py-0.5 text-[10.5px] font-bold text-label transition-colors hover:text-[#0a84ff]"
                >
                  {pickLang(useStore.getState().settings.voice.lang).startsWith("bn") ? "BN" : "EN"}
                </button>
                <button
                  type="button"
                  onClick={toggleMic}
                  aria-label="Stop dictation"
                  className="press flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ff3b30] text-white"
                >
                  <Square size={9} fill="currentColor" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {sugOpen && followUpSuggestions.length > 0 && !listening && (
              <motion.div
                key="sug-strip"
                initial={{ opacity: 0, y: 8, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.985 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="sug-strip mb-1.5"
              >
                {followUpSuggestions.map((sug, idx) => (
                  <div
                    key={`${latestAssistant?.id}-sug-${idx}`}
                    className="sug-pill py-1 pr-1 pl-1.5"
                    style={{ animationDelay: `${idx * 45}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => sendSuggestion(sug)}
                      className="press flex min-w-0 items-center gap-1.5 text-left text-[11.5px] font-semibold leading-[1.35] text-label hover:text-[#0a84ff] sm:text-[12px]"
                    >
                      <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0a84ff] to-[#5e5ce6] text-white shadow-[0_2px_6px_rgba(10,132,255,.3)]">
                        {idx === 0 ? <Sparkles size={9.5} /> : <CornerDownRight size={9.5} />}
                      </span>
                      <span className="whitespace-normal break-words">{sug}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSugOpen(false);
                        editSuggestion(sug);
                      }}
                      title="এডিট করে পাঠান"
                      className="press flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-fill/75 text-label2 transition-colors hover:bg-[#0a84ff]/15 hover:text-[#0a84ff]"
                    >
                      <Pencil size={9.5} />
                    </button>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          <div
            className={cn(
              "lg-card rounded-[28px] px-2.5 pt-2.5 pb-2.5 transition-shadow",
              listening && "ring-2 ring-[#ff3b30]/60",
            )}
          >
            <textarea
              ref={taRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !(e.nativeEvent as any).isComposing &&
                  window.innerWidth >= 768
                ) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={listening ? (lang === "bn" ? "শুনছি…" : "Listening…") : lang === "bn" ? "VisaHOBe এজেন্টকে জিজ্ঞাসা করুন…" : "Message VisaHOBe Agent…"}
              className="block max-h-[220px] min-h-[38px] w-full resize-none bg-transparent px-3.5 py-1.5 text-[16px] leading-6 outline-none placeholder:text-label3"
            />
            <div className="mt-1.5 flex items-center gap-1.5 px-0.5">
              <button
                onClick={() => fileRef.current?.click()}
                title="Upload any file or document"
                className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 hover:bg-fill hover:text-[#007aff]"
              >
                <Paperclip size={18.5} />
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  onFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                onClick={() => setModelOpen(true)}
                className="press flex h-7 min-w-0 items-center gap-1.5 rounded-full bg-fill/85 px-2.5 text-[11.5px] font-semibold tracking-tight text-label2 transition-colors hover:text-label"
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: providerReady ? "#34c759" : "#ff9500" }}
                />
                <span className="font-display truncate">{composerBadgeLabel}</span>
                <ChevronDown size={11} className="shrink-0 opacity-65" />
              </button>
              <div className="flex-1" />
              {followUpSuggestions.length > 0 && !busy && (
                <button
                  type="button"
                  onClick={() => setSugOpen((v) => !v)}
                  title={sugOpen ? "সাজেশন লুকান" : "পরবর্তী সাজেশন দেখুন"}
                  aria-label={sugOpen ? "Hide suggestions" : "Show suggestions"}
                  className={cn(
                    "press relative flex h-9 w-9 items-center justify-center rounded-full transition-all",
                    sugOpen
                      ? "bg-gradient-to-br from-[#0a84ff]/18 to-[#5e5ce6]/18 text-[#0a84ff] ring-1 ring-[#0a84ff]/28"
                      : "text-label2 hover:bg-[#0a84ff]/10 hover:text-[#0a84ff]",
                  )}
                >
                  <Sparkles size={17.5} />
                  {!sugOpen && (
                    <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#0a84ff] shadow-[0_0_6px_#0a84ff]" />
                  )}
                </button>
              )}
              <button
                onClick={toggleMic}
                title={listening ? "Stop voice" : "Voice input"}
                className={cn(
                  "press flex h-9 w-9 items-center justify-center rounded-full transition-all",
                  listening
                    ? "bg-[#ff3b30] text-white shadow-[0_4px_14px_rgba(255,59,48,.4)]"
                    : "text-label2 hover:bg-fill hover:text-[#007aff]",
                )}
              >
                <Mic size={18.5} />
              </button>
              {busy ? (
                <button
                  onClick={() => stopBot(botId)}
                  className="press flex h-10 w-10 items-center justify-center rounded-full bg-label text-[var(--surface)]"
                >
                  <Square size={13} fill="currentColor" />
                </button>
              ) : (
                <button
                  onClick={() => send()}
                  disabled={(!input.trim() && !files.length) || extracting}
                  className="press flex h-10 w-10 items-center justify-center rounded-full bg-[#007aff] text-white shadow-[0_4px_16px_rgba(0,122,255,.42)] transition-all disabled:bg-fill2 disabled:text-label3 disabled:shadow-none"
                >
                  <ArrowUp size={20} strokeWidth={2.6} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Model switcher */}
      <Sheet open={modelOpen} onClose={() => setModelOpen(false)} title="VisaHOBe Agent · Engine">
        <div className="p-4">
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => {
            const pReady = p === "gemini" ? (aiStatus ? !!aiStatus.gemini : true) : true;
            return (
              <div key={p} className="mb-4">
                <div className="mb-1.5 flex items-center gap-2 px-2 text-[13px] uppercase text-label2">
                  <span>{PROVIDERS[p].label}</span>
                  <span
                    className={cn(
                      "ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold normal-case",
                      pReady
                        ? "bg-[#34c759]/12 text-[#34c759]"
                        : "bg-[#ff9500]/12 text-[#ff9500]",
                    )}
                  >
                    {pReady ? PROVIDERS[p].badge : "Add Secret"}
                  </span>
                </div>
                <div className="overflow-hidden rounded-[14px] bg-surface">
                  {PROVIDERS[p].models.map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        updateBot(botId, { provider: p, model: m });
                        setModelOpen(false);
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[15px] shadow-[inset_0_-0.5px_0_var(--sep)] last:shadow-none active:bg-fill"
                    >
                      <span className="truncate">{m}</span>
                      {bot.provider === p && bot.model === m && (
                        <span className="text-[#007aff]">✓</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Sheet>

      {/* Operating Countries quick-launch sheet */}
      <Sheet open={countriesOpen} onClose={() => setCountriesOpen(false)} title="Operating Countries">
        <div className="px-4 pt-1 pb-8">
          <CountryCardsGrid
            botId={botId}
            onSelect={() => {
              setCountriesOpen(false);
              setRT({ computerFull: true, rightTab: "computer" });
            }}
          />
        </div>
      </Sheet>

      {/* App preview */}
      <Sheet
        open={!!preview}
        onClose={() => setPreview(null)}
        title="App preview"
        size="full"
        right={
          <button
            onClick={() => {
              const b = new Blob([preview ?? ""], { type: "text/html" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(b);
              a.download = "app.html";
              a.click();
            }}
            className="press flex h-8 w-8 items-center justify-center rounded-full text-[#007aff]"
          >
            <Download size={18} />
          </button>
        }
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-center gap-2 px-4 pb-3">
            {(
              [
                ["phone", Smartphone],
                ["tablet", Tablet],
                ["desktop", Monitor],
              ] as const
            ).map(([d, I]) => (
              <button
                key={d}
                onClick={() => setDevice(d)}
                className={cn(
                  "press flex h-8 w-10 items-center justify-center rounded-lg",
                  device === d ? "bg-surface text-[#007aff] shadow-sm" : "text-label2",
                )}
              >
                <I size={16} />
              </button>
            ))}
            <button
              onClick={() => setPKey((k) => k + 1)}
              className="press flex h-8 w-10 items-center justify-center rounded-lg text-label2"
            >
              <RefreshCw size={15} />
            </button>
          </div>
          <div className="flex min-h-[60vh] flex-1 justify-center overflow-auto bg-fill p-3">
            <iframe
              key={pKey}
              title="preview"
              srcDoc={preview ?? ""}
              sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
              className="h-full min-h-[60vh] rounded-xl bg-white shadow-xl transition-all duration-300"
              style={{ width: deviceW, maxWidth: "100%" }}
            />
          </div>
        </div>
      </Sheet>
      {/* Gemini-style AI Image Studio */}
      {editImgIdx !== null && files[editImgIdx]?.previewUrl && (
        <ImageStudioSheet
          open={editImgIdx !== null}
          src={files[editImgIdx].previewUrl!}
          name={files[editImgIdx].name}
          onClose={() => setEditImgIdx(null)}
          onToast={showToast}
          onApply={(dataUrl, newName) => {
            setFiles((prev) =>
              prev.map((item, idx) =>
                idx === editImgIdx
                  ? { ...item, name: newName, previewUrl: dataUrl, mimeType: "image/png" }
                  : item,
              ),
            );
          }}
        />
      )}

      {/* Artifacts Studio */}
      <ArtifactsSheet
        open={artifactsOpen}
        active={activeArtifact}
        onSelect={setActiveArtifact}
        onClose={() => setArtifactsOpen(false)}
        onToast={showToast}
      />

      {/* Gemini-style Inline PDF Preview Modal */}
      <PdfPreviewSheet
        data={pdfPreview}
        onClose={() => setPdfPreview(null)}
        onToast={showToast}
      />
    </div>
  );
}
