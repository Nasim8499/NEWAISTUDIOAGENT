// @ts-nocheck
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, FileDown, FileType2, Trash2, ChevronLeft, Layers } from "lucide-react";
import { Sheet } from "./ui";
import { pdfFromMarkdown, docFromMarkdown } from "../lib/pdf";
import { useStore } from "../lib/store";

export interface ActiveArtifact {
  id: string;
  title: string;
  content: string;
  kind?: "markdown" | "image" | "html";
  createdAt?: number;
}

export default function ArtifactsSheet({
  open,
  active,
  onSelect,
  onClose,
  onToast,
}: {
  open: boolean;
  active: ActiveArtifact | null;
  onSelect: (a: ActiveArtifact | null) => void;
  onClose: () => void;
  onToast: (t: string) => void;
}) {
  const artifacts = useStore((s) => s.settings.artifacts ?? []) as ActiveArtifact[];
  const setSettings = useStore((s) => s.setSettings);
  const [confirmClear, setConfirmClear] = useState(false);

  const removeOne = (id: string) => {
    setSettings((st) => ({
      ...st,
      artifacts: (st.artifacts ?? []).filter((x: ActiveArtifact) => x.id !== id),
    }));
    if (active?.id === id) onSelect(null);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={active ? active.title : "Artifacts Studio"}
      size="full"
      right={
        active ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="press inline-flex h-8 items-center gap-1 rounded-full bg-fill px-2.5 text-[12px] font-semibold text-label2"
            >
              <ChevronLeft size={14} /> সব
            </button>
            {active.kind !== "image" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(active.content);
                    onToast("কপি হয়েছে");
                  }}
                  title="Copy"
                  className="press flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label2 hover:text-[#0a84ff]"
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pdfFromMarkdown(active.title, active.content);
                    onToast("PDF ডাউনলোড হয়েছে");
                  }}
                  className="press inline-flex h-8 items-center gap-1 rounded-full bg-[#0a84ff]/12 px-2.5 text-[11.5px] font-semibold text-[#0a84ff]"
                >
                  <FileDown size={13} /> PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    docFromMarkdown(active.title, active.content);
                    onToast("DOC ডাউনলোড হয়েছে");
                  }}
                  className="press inline-flex h-8 items-center gap-1 rounded-full bg-[#5e5ce6]/12 px-2.5 text-[11.5px] font-semibold text-[#5e5ce6]"
                >
                  <FileType2 size={13} /> DOC
                </button>
              </>
            )}
          </div>
        ) : artifacts.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                setTimeout(() => setConfirmClear(false), 2600);
                return;
              }
              setSettings((st) => ({ ...st, artifacts: [] }));
              setConfirmClear(false);
              onToast("সব আর্টিফ্যাক্ট মুছে ফেলা হয়েছে");
            }}
            className="press rounded-full bg-fill px-3 py-1 text-[12px] font-semibold text-label2 hover:text-[#ff3b30]"
          >
            {confirmClear ? "নিশ্চিত করুন" : "Clear"}
          </button>
        ) : null
      }
    >
      <div className="h-full overflow-y-auto px-3 pb-8 sm:px-5">
        {active ? (
          <div className="reply-card mx-auto max-w-[780px] p-4 sm:p-6">
            {active.kind === "image" ? (
              <div className="space-y-3 text-center">
                <img
                  src={active.content}
                  alt={active.title}
                  className="mx-auto max-h-[68vh] rounded-[18px] object-contain shadow-lg"
                />
                <a
                  href={active.content}
                  download={`${active.title.replace(/\s+/g, "-")}.png`}
                  className="press inline-flex items-center gap-1.5 rounded-full bg-[#0a84ff] px-4 py-2 text-[13px] font-semibold text-white"
                >
                  <FileDown size={14} /> ছবি ডাউনলোড
                </a>
              </div>
            ) : (
              <div className="md">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a: ({ node, ...p }) => <a {...p} target="_blank" rel="noreferrer" />,
                    table: ({ node, ...p }) => (
                      <div className="md-table-card">
                        <table {...p} />
                      </div>
                    ),
                  }}
                >
                  {active.content}
                </ReactMarkdown>
              </div>
            )}
          </div>
        ) : artifacts.length === 0 ? (
          <div className="flex min-h-[45vh] flex-col items-center justify-center gap-2 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0a84ff]/10 text-[#0a84ff]">
              <Layers size={22} />
            </span>
            <div className="text-[15px] font-semibold text-label">এখনো কোনো Artifact সেভ করা হয়নি</div>
            <div className="max-w-[260px] text-[12.5px] text-label2">
              যেকোনো রিপ্লাইয়ের <strong>Artifact</strong> বাটনে ট্যাপ করলে এখানে পূর্ণ ভিউ, PDF ও DOC হিসেবে সংরক্ষিত হবে।
            </div>
          </div>
        ) : (
          <div className="mx-auto grid max-w-[780px] gap-2.5 sm:grid-cols-2">
            {artifacts.map((art) => (
              <div
                key={art.id}
                className="reply-card group flex flex-col justify-between gap-2 p-3.5"
              >
                <button
                  type="button"
                  onClick={() => onSelect(art)}
                  className="flex-1 text-left"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#0a84ff]/12 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#0a84ff]">
                      {art.kind || "doc"}
                    </span>
                    <span className="ml-auto text-[10.5px] text-label3">
                      {art.createdAt ? new Date(art.createdAt).toLocaleDateString() : ""}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[14px] font-bold text-label">{art.title}</div>
                  {art.kind !== "image" && art.content && (
                    <div className="mt-1 line-clamp-2 text-[12px] text-label2">
                      {art.content.replace(/[#*`>|_[\]]/g, " ").slice(0, 110)}
                    </div>
                  )}
                </button>
                <div className="flex items-center gap-1 border-t border-sep/40 pt-2">
                  <button
                    type="button"
                    onClick={() => onSelect(art)}
                    className="press flex-1 rounded-full bg-[#0a84ff]/10 py-1 text-[11.5px] font-semibold text-[#0a84ff]"
                  >
                    খুলুন
                  </button>
                  <button
                    type="button"
                    onClick={() => removeOne(art.id)}
                    className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill/60 text-label2 hover:text-[#ff3b30]"
                  >
                    <Trash2 size={12.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
