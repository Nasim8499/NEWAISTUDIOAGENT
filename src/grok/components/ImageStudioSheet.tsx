// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  RotateCw,
  FlipHorizontal,
  Download,
  Check,
  Wand2,
  SlidersHorizontal,
  Crop,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Sheet } from "./ui";
import { cn } from "../utils/cn";

type AspectPreset = "original" | "1:1" | "3:4" | "passport" | "16:9";

const ASPECTS: { id: AspectPreset; label: string; ratio?: number }[] = [
  { id: "original", label: "অরিজিনাল" },
  { id: "passport", label: "পাসপোর্ট 35×45", ratio: 35 / 45 },
  { id: "1:1", label: "1:1" , ratio: 1 },
  { id: "3:4", label: "3:4", ratio: 3 / 4 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];

const AI_PRESETS = [
  {
    label: "✨ অটো এনহ্যান্স",
    prompt: "Enhance image lighting, sharpness, skin clarity, and balanced natural colors cleanly while keeping the subject completely faithful.",
  },
  {
    label: "🪪 পাসপোর্ট সাদা ব্যাকগ্রাউন্ড",
    prompt: "Convert this into a clean official visa/passport photo with a pure solid white background, balanced studio front lighting, natural face, no shadows.",
  },
  {
    label: "📄 ডকুমেন্ট ক্লিন ও শার্প",
    prompt: "Restore and flatten this document scan cleanly, sharpen text contrast, pure crisp white paper background, remove shadows and glare.",
  },
  {
    label: "🌅 প্রিমিয়াম স্টুডিও লাইট",
    prompt: "Give this photo crisp soft studio lighting, balanced highlights, clean color grading, and ultra-polished magazine quality.",
  },
];

const FILTER_PRESETS = [
  { id: "normal", label: "স্বাভাবিক", b: 100, c: 100, s: 100 },
  { id: "bright", label: "উজ্জ্বল", b: 112, c: 108, s: 106 },
  { id: "vivid", label: "ভাইব্র্যান্ট", b: 104, c: 114, s: 132 },
  { id: "doc", label: "ডকুমেন্ট", b: 116, c: 138, s: 18 },
  { id: "bw", label: "B&W", b: 105, c: 122, s: 0 },
];

export default function ImageStudioSheet({
  open,
  src,
  name,
  onClose,
  onApply,
  onToast,
}: {
  open: boolean;
  src: string;
  name: string;
  onClose: () => void;
  onApply: (dataUrl: string, newName: string) => void;
  onToast: (t: string) => void;
}) {
  const [activeUrl, setActiveUrl] = useState(src);
  const [tab, setTab] = useState<"ai" | "adjust" | "crop">("ai");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [rotate, setRotate] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [aspect, setAspect] = useState<AspectPreset>("original");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (open) {
      setActiveUrl(src);
      setBrightness(100);
      setContrast(100);
      setSaturation(100);
      setRotate(0);
      setFlipX(false);
      setAspect("original");
      setPrompt("");
    }
  }, [open, src]);

  const exportEdited = async (): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const ratio = ASPECTS.find((a) => a.id === aspect)?.ratio;
        const rotRad = (rotate * Math.PI) / 180;
        const swapped = rotate % 180 !== 0;
        const srcW = swapped ? img.height : img.width;
        const srcH = swapped ? img.width : img.height;

        let cropW = srcW;
        let cropH = srcH;
        if (ratio) {
          if (srcW / srcH > ratio) {
            cropW = Math.round(srcH * ratio);
          } else {
            cropH = Math.round(srcW / ratio);
          }
        }
        const canvas = canvasRef.current ?? document.createElement("canvas");
        canvas.width = cropW;
        canvas.height = cropH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(activeUrl);
          return;
        }
        ctx.clearRect(0, 0, cropW, cropH);
        ctx.save();
        ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
        ctx.translate(cropW / 2, cropH / 2);
        if (flipX) ctx.scale(-1, 1);
        ctx.rotate(rotRad);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
        resolve(canvas.toDataURL("image/png"));
      };
      img.onerror = () => resolve(activeUrl);
      img.src = activeUrl;
    });
  };

  const runAiEdit = async (customPrompt?: string) => {
    const p = (customPrompt ?? prompt).trim();
    if (!p || busy) return;
    setBusy(true);
    try {
      const baseImg = await exportEdited();
      const res = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: p, imageDataUrl: baseImg }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok || !j.url) {
        onToast(j.error || "ইমেজ এডিট করা যায়নি, আবার চেষ্টা করুন");
        return;
      }
      setActiveUrl(j.url);
      setBrightness(100);
      setContrast(100);
      setSaturation(100);
      setRotate(0);
      setFlipX(false);
      setAspect("original");
      setPrompt("");
      onToast("ইমেজ আপডেট হয়েছে");
    } catch {
      onToast("নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন");
    } finally {
      setBusy(false);
    }
  };

  const resetAll = () => {
    setActiveUrl(src);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setRotate(0);
    setFlipX(false);
    setAspect("original");
    setPrompt("");
  };

  const handleDownload = async () => {
    const url = await exportEdited();
    const a = document.createElement("a");
    a.href = url;
    a.download = `visahobe-edited-${Date.now()}.png`;
    a.click();
    onToast("ছবি ডাউনলোড হয়েছে");
  };

  const handleApply = async () => {
    const url = await exportEdited();
    onApply(url, name.replace(/\.[^.]+$/, "") + "-edited.png");
    onClose();
    onToast("এডিট করা ছবি চ্যাটে যুক্ত হয়েছে");
  };

  const previewStyle = {
    filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
    transform: `rotate(${rotate}deg) scaleX(${flipX ? -1 : 1})`,
    aspectRatio: ASPECTS.find((a) => a.id === aspect)?.ratio
      ? String(ASPECTS.find((a) => a.id === aspect)?.ratio)
      : undefined,
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="AI Image Studio"
      size="full"
      right={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetAll}
            title="Reset"
            className="press flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label2 hover:text-label"
          >
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Download"
            className="press flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label2 hover:text-[#0a84ff]"
          >
            <Download size={15} />
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="press inline-flex h-8 items-center gap-1 rounded-full bg-gradient-to-r from-[#0a84ff] to-[#5e5ce6] px-3 text-[12.5px] font-semibold text-white shadow-[0_4px_14px_rgba(10,132,255,.35)]"
          >
            <Check size={14} strokeWidth={2.6} /> সেভ
          </button>
        </div>
      }
    >
      <div className="flex h-full flex-col gap-3 px-3 pb-6 sm:px-5">
        <canvas ref={canvasRef} className="hidden" />

        {/* Animated Liquid Glass Preview Stage */}
        <div className="reply-card relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden bg-fill/35 p-3">
          {busy && (
            <div className="fade-in absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-surface/65 backdrop-blur-xl">
              <span className="gemini-orb h-11 w-11 rounded-full" />
              <div className="shimmer-text text-[13.5px] font-semibold">
                AI দিয়ে ছবিটি পলিশ করা হচ্ছে…
              </div>
              <Loader2 size={15} className="animate-spin text-[#0a84ff]" />
            </div>
          )}
          <img
            src={activeUrl}
            alt={name}
            style={previewStyle}
            className="max-h-[46vh] max-w-full rounded-[16px] object-cover shadow-[0_14px_40px_rgba(15,23,42,.18)] transition-all duration-300"
          />
        </div>

        {/* Studio mode tabs */}
        <div className="flex items-center gap-1.5 rounded-full bg-fill/70 p-1">
          {[
            { id: "ai", label: "AI এডিট", icon: Wand2 },
            { id: "adjust", label: "কালার ও লাইট", icon: SlidersHorizontal },
            { id: "crop", label: "ক্রপ ও সাইজ", icon: Crop },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as "ai" | "adjust" | "crop")}
                className={cn(
                  "press flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-semibold transition-all",
                  active
                    ? "bg-surface text-[#0a84ff] shadow-sm"
                    : "text-label2 hover:text-label",
                )}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {/* Active Controls */}
        {tab === "ai" && (
          <div className="fade-up space-y-2.5">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              {AI_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={busy}
                  onClick={() => runAiEdit(p.prompt)}
                  className="sug-pill shrink-0 px-3 py-1.5 text-[12px] font-semibold text-label hover:text-[#0a84ff] disabled:opacity-50"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="lg-card flex items-center gap-2 rounded-full py-1.5 pr-1.5 pl-4">
              <Sparkles size={15} className="shrink-0 text-[#0a84ff]" />
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") runAiEdit();
                }}
                placeholder="কিভাবে এডিট করতে চান লিখুন…"
                className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-label3"
              />
              <button
                type="button"
                disabled={busy || !prompt.trim()}
                onClick={() => runAiEdit()}
                className="press rounded-full bg-gradient-to-r from-[#0a84ff] to-[#5e5ce6] px-4 py-1.5 text-[12.5px] font-semibold text-white disabled:opacity-45"
              >
                এডিট
              </button>
            </div>
          </div>
        )}

        {tab === "adjust" && (
          <div className="fade-up space-y-3 rounded-[20px] bg-surface/75 p-3.5 shadow-sm">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {FILTER_PRESETS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setBrightness(f.b);
                    setContrast(f.c);
                    setSaturation(f.s);
                  }}
                  className="press shrink-0 rounded-full bg-fill/80 px-3 py-1 text-[12px] font-semibold text-label hover:bg-[#0a84ff]/15 hover:text-[#0a84ff]"
                >
                  {f.label}
                </button>
              ))}
            </div>
            {[
              { label: "Brightness", val: brightness, set: setBrightness, min: 50, max: 160 },
              { label: "Contrast", val: contrast, set: setContrast, min: 60, max: 180 },
              { label: "Saturation", val: saturation, set: setSaturation, min: 0, max: 180 },
            ].map((sl) => (
              <div key={sl.label} className="flex items-center gap-3">
                <span className="w-20 text-[12px] font-semibold text-label2">{sl.label}</span>
                <input
                  type="range"
                  min={sl.min}
                  max={sl.max}
                  value={sl.val}
                  onChange={(e) => sl.set(Number(e.target.value))}
                  className="flex-1 accent-[#0a84ff]"
                />
                <span className="w-9 text-right text-[11.5px] font-semibold text-label2">{sl.val}%</span>
              </div>
            ))}
          </div>
        )}

        {tab === "crop" && (
          <div className="fade-up space-y-3 rounded-[20px] bg-surface/75 p-3.5 shadow-sm">
            <div className="flex flex-wrap gap-1.5">
              {ASPECTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAspect(a.id)}
                  className={cn(
                    "press rounded-full px-3 py-1.5 text-[12px] font-semibold transition-all",
                    aspect === a.id
                      ? "bg-[#0a84ff] text-white"
                      : "bg-fill/80 text-label hover:bg-[#0a84ff]/12",
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRotate((r) => (r + 90) % 360)}
                className="press flex flex-1 items-center justify-center gap-1.5 rounded-full bg-fill/80 py-2 text-[12.5px] font-semibold"
              >
                <RotateCw size={14} /> ৯০° ঘোরান
              </button>
              <button
                type="button"
                onClick={() => setFlipX((v) => !v)}
                className="press flex flex-1 items-center justify-center gap-1.5 rounded-full bg-fill/80 py-2 text-[12.5px] font-semibold"
              >
                <FlipHorizontal size={14} /> ফ্লিপ
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
