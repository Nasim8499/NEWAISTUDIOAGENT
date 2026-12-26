// @ts-nocheck
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  X,
  Printer,
  FileDown,
  FileType2,
  Copy,
  CloudUpload,
  Check,
  Loader2,
  Compass,
} from "lucide-react";
import { pdfFromMarkdown, docFromMarkdown } from "../lib/pdf";
import { getGoogleToken } from "../lib/google-auth";
import { driveUploadText } from "../lib/google";

export interface PdfPreviewPayload {
  title: string;
  markdown: string;
  country?: string;
}

export default function PdfPreviewSheet({
  data,
  onClose,
  onToast,
}: {
  data: PdfPreviewPayload | null;
  onClose: () => void;
  onToast: (t: string) => void;
}) {
  const [savingDrive, setSavingDrive] = useState(false);
  const [savedDrive, setSavedDrive] = useState(false);

  if (!data) return null;

  const estPages = Math.max(1, Math.ceil(data.markdown.length / 2600));
  const wordCount = data.markdown.trim().split(/\s+/).filter(Boolean).length;

  const handlePrintPdf = () => {
    window.print();
    onToast("Save as PDF এ ক্লিক করুন — বাংলা ১০০% নিখুঁত আসবে");
  };

  const handleSaveToDrive = async () => {
    const token = getGoogleToken();
    if (!token) {
      onToast("আগে Profile → Workspace থেকে Google Drive কানেক্ট করুন");
      return;
    }
    setSavingDrive(true);
    try {
      const safeName = `${data.title.replace(/[^\w\u0980-\u09FF-]+/g, "-").slice(0, 48) || "visahobe-report"}.md`;
      await driveUploadText(token, safeName, `# ${data.title}\n\n${data.markdown}`, "text/markdown");
      setSavedDrive(true);
      onToast("Google Drive-এ সেভ হয়েছে!");
      setTimeout(() => setSavedDrive(false), 3000);
    } catch (e: any) {
      onToast(String(e?.message ?? "Drive upload failed").slice(0, 90));
    } finally {
      setSavingDrive(false);
    }
  };

  return (
    <div className="pdf-print-root fade-in fixed inset-0 z-[92] flex flex-col bg-black/45 backdrop-blur-xl">
      {/* Toolbar */}
      <div className="no-print lg-bar pt-safe flex h-auto shrink-0 flex-wrap items-center gap-1.5 px-3 py-2 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#ff3b30] to-[#ff6961] text-[10px] font-black text-white shadow-sm">
            PDF
          </span>
          <div className="min-w-0">
            <div className="font-display truncate text-[13.5px] font-bold text-label">
              {data.title}
            </div>
            <div className="text-[10.5px] text-label2">
              {estPages} page{estPages > 1 ? "s" : ""} · {wordCount} words{data.country ? ` · ${data.country}` : ""}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrintPdf}
          className="press inline-flex h-7 items-center gap-1 rounded-full bg-[#0a84ff] px-2.5 text-[11.5px] font-semibold text-white shadow-[0_3px_12px_rgba(10,132,255,.35)]"
        >
          <Printer size={12.5} /> Print / PDF
        </button>
        <button
          type="button"
          onClick={() => {
            docFromMarkdown(data.title, data.markdown);
            onToast("Word DOC ডাউনলোড হয়েছে");
          }}
          className="press inline-flex h-7 items-center gap-1 rounded-full bg-[#5e5ce6]/15 px-2.5 text-[11.5px] font-semibold text-[#5e5ce6]"
          title="Download Bengali Word DOC"
        >
          <FileType2 size={12.5} /> DOC
        </button>
        <button
          type="button"
          onClick={() => {
            pdfFromMarkdown(data.title, data.markdown);
            onToast("PDF ডাউনলোড হয়েছে");
          }}
          className="press hidden h-7 items-center gap-1 rounded-full bg-fill px-2.5 text-[11.5px] font-semibold text-label sm:inline-flex"
          title="Direct PDF download"
        >
          <FileDown size={12.5} /> Quick PDF
        </button>
        <button
          type="button"
          onClick={handleSaveToDrive}
          disabled={savingDrive}
          className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill text-label2 hover:text-[#34c759]"
          title="Save to Google Drive"
        >
          {savingDrive ? (
            <Loader2 size={13} className="animate-spin" />
          ) : savedDrive ? (
            <Check size={13} className="text-[#34c759]" />
          ) : (
            <CloudUpload size={13} />
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(data.markdown);
            onToast("কপি হয়েছে");
          }}
          className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill text-label2 hover:text-[#0a84ff]"
          title="Copy text"
        >
          <Copy size={13} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill2 text-label"
          aria-label="Close PDF preview"
        >
          <X size={14} />
        </button>
      </div>

      {/* A4 Sheet Canvas */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6 sm:py-7">
        <article className="pdf-a4-page mx-auto w-full max-w-[794px] overflow-hidden rounded-[22px] bg-white text-[#14171f] shadow-[0_24px_70px_rgba(0,0,0,.38)]">
          {/* Executive VisaHOBe Banner */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#0a84ff] via-[#5e5ce6] to-[#9b51e0] px-6 py-6 text-white sm:px-9 sm:py-7">
            <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
            <div className="relative flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#0a84ff] shadow-sm">
                <Compass size={18} strokeWidth={2.4} />
              </span>
              <div>
                <div className="text-[10.5px] font-bold tracking-[0.14em] uppercase opacity-95">
                  VISAHOBE PTE. LTD.
                </div>
                <div className="text-[10px] opacity-80">VisaHOBe AI Agent · Official Document Pack</div>
              </div>
              {data.country && (
                <span className="ml-auto rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-sm">
                  {data.country}
                </span>
              )}
            </div>
            <h1 className="font-display relative mt-4 text-[20px] font-extrabold leading-snug tracking-tight sm:text-[24px]">
              {data.title}
            </h1>
            <div className="relative mt-1.5 text-[11.5px] opacity-85">
              {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} · {estPages} page estimate · {wordCount} words
            </div>
          </div>

          {/* Body Content — Bengali + English crisp typography */}
          <div className="pdf-body px-5 py-6 text-[13.5px] leading-[1.78] sm:px-9 sm:py-8 sm:text-[14.25px]">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                h1: ({ node, ...p }) => <h1 className="mt-5 mb-2 text-[19px] font-extrabold text-[#0a58ca]" {...p} />,
                h2: ({ node, ...p }) => <h2 className="mt-5 mb-2 border-b border-[#e5eaf3] pb-1.5 text-[15.5px] font-bold text-[#14171f]" {...p} />,
                h3: ({ node, ...p }) => <h3 className="mt-4 mb-1.5 text-[14px] font-bold text-[#2b3445]" {...p} />,
                p: ({ node, ...p }) => <p className="my-2 text-[#1f2430]" {...p} />,
                ul: ({ node, ...p }) => <ul className="my-2 list-disc pl-5 text-[#1f2430]" {...p} />,
                ol: ({ node, ...p }) => <ol className="my-2 list-decimal pl-5 text-[#1f2430]" {...p} />,
                li: ({ node, ...p }) => <li className="my-1" {...p} />,
                blockquote: ({ node, ...p }) => (
                  <blockquote className="my-3 rounded-r-xl border-l-4 border-[#0a84ff] bg-[#f2f7ff] px-3.5 py-2 text-[#1f2430]" {...p} />
                ),
                table: ({ node, ...p }) => (
                  <div className="my-3 overflow-x-auto rounded-xl border border-[#dfe5f0]">
                    <table className="w-full border-collapse text-left text-[12.5px]" {...p} />
                  </div>
                ),
                th: ({ node, ...p }) => (
                  <th className="border-b border-[#d5deed] bg-[#eef4ff] px-3 py-2 font-bold text-[#0f172a]" {...p} />
                ),
                td: ({ node, ...p }) => (
                  <td className="border-b border-[#e9edf5] px-3 py-2 align-top text-[#1f2430]" {...p} />
                ),
                a: ({ node, ...p }) => (
                  <a className="font-medium text-[#0a84ff] underline-offset-2 hover:underline" target="_blank" rel="noreferrer" {...p} />
                ),
              }}
            >
              {data.markdown}
            </ReactMarkdown>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-[#e5eaf3] bg-[#f8faff] px-6 py-3.5 text-[10.5px] text-[#64748b] sm:px-9">
            <span className="font-bold tracking-wide text-[#0a84ff]">VISAHOBE PTE. LTD.</span>
            <span>Prepared by VisaHOBe AI Agent</span>
          </div>
        </article>
      </div>
    </div>
  );
}
