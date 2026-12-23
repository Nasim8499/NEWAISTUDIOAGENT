// @ts-nocheck
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Save,
  RotateCcw,
  Copy,
  Download,
  Code2,
  Eye,
  Plus,
  Loader2,
  CheckCircle2,
  FileText,
  Sparkles,
} from "lucide-react";
import { useRuntime } from "../lib/store";
import { LargeTitle } from "./ui";
import { cn } from "../utils/cn";

interface SkillFile {
  id: string;
  path: string;
  title: string;
  group: "Core" | "Codes" | "Checklists" | "Templates";
  language: "markdown" | "json" | "html";
  content: string;
  updatedAt: number;
}

export default function SkillsEditor() {
  const toast = useRuntime((s) => s.showToast);
  const [files, setFiles] = useState<SkillFile[]>([]);
  const [activeId, setActiveId] = useState<string>("skill-md");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"split" | "edit" | "preview">("split");
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/skills");
      if (r.ok) {
        const j = await r.json();
        const list: SkillFile[] = j.files ?? [];
        setFiles(list);
        const target = list.find((f) => f.id === activeId) ?? list[0];
        if (target) {
          setActiveId(target.id);
          setDraft(target.content);
          setDirty(false);
        }
      }
    } catch {
      toast("Could not load backend skill files");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const active = files.find((f) => f.id === activeId);

  const pickFile = (f: SkillFile) => {
    if (dirty && !confirm("Discard unsaved edits to this file?")) return;
    setActiveId(f.id);
    setDraft(f.content);
    setDirty(false);
  };

  const save = async () => {
    if (!active) return;
    setSaving(true);
    try {
      const r = await fetch("/api/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          file: { ...active, content: draft },
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Save failed");
      setFiles(j.files ?? files);
      setDirty(false);
      setSavedAt(Date.now());
      toast(`Saved ${active.path} — live backend updated`);
    } catch (e: any) {
      toast(String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  const resetAll = async () => {
    if (!confirm("Reset all SKILL.md & reference files to defaults?")) return;
    setSaving(true);
    try {
      const r = await fetch("/api/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      const j = await r.json();
      if (r.ok && j.files) {
        setFiles(j.files);
        const target = j.files.find((f: SkillFile) => f.id === activeId) ?? j.files[0];
        if (target) {
          setActiveId(target.id);
          setDraft(target.content);
          setDirty(false);
        }
        toast("Skills reset to defaults");
      }
    } finally {
      setSaving(false);
    }
  };

  const createCustomFile = () => {
    const name = prompt("New file name (e.g. codes/australia.md or app.html):")?.trim();
    if (!name) return;
    const isHtml = /\.html$/i.test(name);
    const id = "custom-" + Date.now().toString(36);
    const next: SkillFile = {
      id,
      path: name,
      title: name.split("/").pop() || name,
      group: isHtml ? "Templates" : "Codes",
      language: isHtml ? "html" : "markdown",
      content: isHtml
        ? `<!doctype html>\n<html><body style="font-family:system-ui;padding:24px">\n  <h1>Live Preview</h1>\n  <p>Edit code on the left to preview instantly.</p>\n</body></html>`
        : `# ${name}\n\nWrite rules, refusal codes, or checklists here.\n`,
      updatedAt: Date.now(),
    };
    setFiles((prev) => [...prev, next]);
    setActiveId(id);
    setDraft(next.content);
    setDirty(true);
  };

  const downloadFile = () => {
    if (!active) return;
    const blob = new Blob([draft], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = active.path.split("/").pop() || "SKILL.md";
    a.click();
  };

  const isHtml = active?.language === "html" || /^<!doctype html/i.test(draft.trim());

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="shrink-0">
        <LargeTitle
          title="Skills & Code"
          sub="Edit SKILL.md, refusal codes & templates."
          right={
            <div className="mb-1 flex items-center gap-1.5">
              <button
                onClick={createCustomFile}
                className="press lg-pill flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold"
              >
                <Plus size={14} /> New
              </button>
              <button
                onClick={save}
                disabled={saving || !active}
                className="press flex h-9 items-center gap-1.5 rounded-full bg-[#007aff] px-4 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(0,122,255,.32)] disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save live
              </button>
            </div>
          }
        />
      </div>

      <div className="mx-4 mb-3 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar md:mx-7">
        {files.map((f) => {
          const on = f.id === activeId;
          return (
            <button
              key={f.id}
              onClick={() => pickFile(f)}
              className={cn(
                "press flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-all",
                on
                  ? "bg-[#5e5ce6] text-white shadow-[0_4px_14px_rgba(94,92,230,.32)]"
                  : "lg-pill text-label2 hover:text-label",
              )}
            >
              <FileText size={12.5} />
              <span>{f.path}</span>
            </button>
          );
        })}
      </div>

      <div className="mx-4 mb-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-sep bg-surface shadow-[0_10px_30px_rgba(0,0,0,.06)] md:mx-7">
        {/* Editor toolbar */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-sep bg-grouped/70 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2 text-[12.5px] font-semibold">
            <Sparkles size={13} className="text-[#5e5ce6]" />
            <span className="truncate font-mono">{active?.path ?? "Loading…"}</span>
            {dirty && <span className="rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[10.5px] text-[#ff9500]">Unsaved</span>}
            {!dirty && savedAt && (
              <span className="flex items-center gap-1 rounded-full bg-[#34c759]/12 px-2 py-0.5 text-[10.5px] text-[#34c759]">
                <CheckCircle2 size={11} /> Synced
              </span>
            )}
          </div>
          <div className="flex-1" />
          <div className="flex items-center rounded-full bg-fill p-0.5 text-[12px] font-semibold">
            {([
              ["edit", "Code", Code2],
              ["split", "Split", FileText],
              ["preview", "Preview", Eye],
            ] as const).map(([id, label, I]) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={cn(
                  "press flex items-center gap-1 rounded-full px-2.5 py-1 transition-all",
                  mode === id ? "bg-surface text-[#007aff] shadow-sm" : "text-label2",
                )}
              >
                <I size={12} /> <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              navigator.clipboard.writeText(draft);
              toast("Copied to clipboard");
            }}
            title="Copy"
            className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill text-label2 hover:text-label"
          >
            <Copy size={13} />
          </button>
          <button
            onClick={downloadFile}
            title="Download"
            className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill text-label2 hover:text-label"
          >
            <Download size={13} />
          </button>
          <button
            onClick={resetAll}
            title="Reset defaults"
            className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill text-label2 hover:text-[#ff3b30]"
          >
            <RotateCcw size={13} />
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex flex-1 items-center justify-center text-label2">
            <Loader2 className="mr-2 animate-spin" size={18} /> Loading backend brain…
          </div>
        ) : (
          <div
            className={cn(
              "grid min-h-0 flex-1 overflow-hidden",
              mode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1",
            )}
          >
            {mode !== "preview" && (
              <textarea
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setDirty(true);
                }}
                spellCheck={false}
                className={cn(
                  "h-full min-h-[260px] w-full resize-none bg-[#0f1117] p-4 font-mono text-[13px] leading-relaxed text-[#e6edf3] outline-none",
                  mode === "split" && "border-b border-sep lg:border-r lg:border-b-0",
                )}
              />
            )}
            {mode !== "edit" && (
              <div className="h-full min-h-[260px] overflow-y-auto bg-surface p-4">
                {isHtml ? (
                  <iframe
                    title="live-skill-preview"
                    srcDoc={draft}
                    sandbox="allow-scripts allow-forms"
                    className="h-full min-h-[360px] w-full rounded-[14px] border border-sep bg-white"
                  />
                ) : (
                  <div className="md text-[14px] leading-relaxed">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{draft}</ReactMarkdown>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
