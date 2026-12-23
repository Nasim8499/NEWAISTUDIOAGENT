// @ts-nocheck
import { useRef, useState } from "react";
import {
  Upload,
  FileText,
  X,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  FileDown,
  MessageSquare,
} from "lucide-react";
import { useStore, useRuntime } from "../lib/store";
import { runBot } from "../lib/agent";
import { pdfFromMarkdown } from "../lib/pdf";
import { LargeTitle, Group, Field, inputCls } from "./ui";
import { cn } from "../utils/cn";

interface DocUpload {
  name: string;
  size: number;
  type: string;
  content: string;
}

interface AnalysisResult {
  case_id: string;
  destination: string;
  visa_type: string;
  verdict: "GREEN" | "AMBER" | "RED";
  fixable_in: string;
  escalate_to_human: boolean;
  summary: string;
  key_details: string[];
  refusal_codes: string[];
  blockers: string[];
  document_checks: {
    doc_name: string;
    status: "OK" | "WARN" | "FAIL";
    issues: string[];
    remedy: string;
  }[];
  next_steps: string[];
  route_recommendation: string;
  model_used: string;
}

const DESTINATIONS = [
  "United Kingdom (Standard Visitor / Student)",
  "Schengen (Tourist / Business)",
  "United States (B1/B2 / F1)",
  "Canada (Visitor / Study / Work)",
  "Australia (Visitor / Student)",
  "UAE / Gulf Work Visa",
  "Malaysia / Thailand / Singapore",
];

const VISA_TYPES = ["Visitor / Tourist", "Student", "Work / Permit", "Business", "Reapplication (Refused)"];

export default function VisaIntakeView({ onOpenVisaChat }: { onOpenVisaChat?: () => void }) {
  const lang = useStore((s) => s.settings.language);
  const recordEvent = useStore((s) => s.recordEvent);
  const toast = useRuntime((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);

  const [destination, setDestination] = useState(DESTINATIONS[0]);
  const [visaType, setVisaType] = useState(VISA_TYPES[0]);
  const [description, setDescription] = useState("");
  const [docs, setDocs] = useState<DocUpload[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const onFiles = async (list: FileList | null) => {
    if (!list) return;
    const added: DocUpload[] = [];
    for (const f of Array.from(list)) {
      if (f.size > 4_000_000) {
        toast(`${f.name} exceeds 4MB limit`);
        continue;
      }
      const isText =
        /^text\/|json|csv|xml|markdown/.test(f.type) ||
        /\.(txt|md|csv|json|xml|html|log)$/i.test(f.name);
      const content = isText
        ? (await f.text()).slice(0, 6000)
        : `[Attached file: ${f.name}, type: ${f.type || "binary"}, size: ${Math.round(f.size / 1024)} KB — format/seal review required]`;
      added.push({ name: f.name, size: f.size, type: f.type || "file", content });
    }
    setDocs((prev) => [...prev, ...added].slice(0, 12));
  };

  const analyze = async () => {
    if (!description.trim() && !docs.length) {
      toast("Describe the case or upload at least one document");
      return;
    }
    setBusy(true);
    setResult(null);
    const started = Date.now();
    recordEvent({
      botId: "visa",
      botName: "Visa Agent",
      kind: "start",
      label: `Intake · ${destination.split(" ")[0]} (${visaType})`,
    });
    try {
      const r = await fetch("/api/visa-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination,
          visaType,
          language: lang,
          description,
          documents: docs,
        }),
      });
      const j = await r.json();
      if (!r.ok || !j.result) throw new Error(j.error || "Analysis failed");
      const res: AnalysisResult = j.result;
      setResult(res);
      recordEvent({
        botId: "visa",
        botName: "Visa Agent",
        kind: "complete",
        durationMs: Date.now() - started,
        label: `Intake · ${res.case_id} (${res.verdict})`,
        verdict: res.verdict,
      });
      toast(`Case ${res.case_id} evaluated · ${res.verdict}`);
    } catch (e: any) {
      recordEvent({
        botId: "visa",
        botName: "Visa Agent",
        kind: "fail",
        durationMs: Date.now() - started,
        label: String(e?.message ?? e).slice(0, 80),
      });
      toast(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const exportPdf = () => {
    if (!result) return;
    const md = [
      `# Visa Case Assessment — ${result.case_id}`,
      `**Destination:** ${result.destination}`,
      `**Visa Type:** ${result.visa_type}`,
      `**Verdict:** ${result.verdict}  |  **Fixable in:** ${result.fixable_in}  |  **Human Escalation:** ${result.escalate_to_human ? "YES" : "NO"}`,
      "",
      "## Summary",
      result.summary,
      "",
      "## Key Details Identified",
      ...(result.key_details.length ? result.key_details.map((x) => `- ${x}`) : ["- None extracted"]),
      "",
      "## Blockers & Risks",
      ...(result.blockers.length ? result.blockers.map((x) => `- ${x}`) : ["- No critical blockers"]),
      "",
      ...(result.refusal_codes.length ? ["## Refusal Codes", ...result.refusal_codes.map((x) => `- ${x}`), ""] : []),
      "## Document Checks",
      ...result.document_checks.map((d) => `- **${d.doc_name}** [${d.status}]: ${d.issues.join("; ") || "OK"} → Remedy: ${d.remedy}`),
      "",
      "## Personalized Next Steps",
      ...result.next_steps.map((x, i) => `${i + 1}. ${x}`),
      "",
      "## Route Recommendation",
      result.route_recommendation,
    ].join("\n");
    pdfFromMarkdown(`Visa-Case-${result.case_id}`, md);
    toast("Assessment PDF downloaded");
  };

  const sendToVisaChat = () => {
    if (!result) return;
    const prompt = `Follow up on Visa Case ${result.case_id} (${result.destination}, ${result.visa_type}, Verdict: ${result.verdict}).\nSummary: ${result.summary}\nBlockers: ${result.blockers.join("; ") || "None"}\nRefusal Codes: ${result.refusal_codes.join(", ") || "None"}\nBuild the exact action plan, document checklist, and draft the cover letter/SOP.`;
    onOpenVisaChat?.();
    setTimeout(() => runBot("visa", prompt), 120);
  };

  const verdictColor =
    result?.verdict === "GREEN"
      ? "border-[#34c759]/40 bg-[#34c759]/10 text-[#1d7a36] dark:text-[#30d158]"
      : result?.verdict === "RED"
        ? "border-[#ff3b30]/40 bg-[#ff3b30]/10 text-[#c4271d] dark:text-[#ff453a]"
        : "border-[#ff9500]/40 bg-[#ff9500]/10 text-[#b36200] dark:text-[#ff9f0a]";

  return (
    <div className="h-full overflow-y-auto pb-12">
      <LargeTitle
        title="Case Intake & AI Analyzer"
        sub="Describe the visa case and attach documents — AI Gateway extracts key details, flags forensic risks, and returns a GREEN / AMBER / RED plan."
      />

      <div className="px-4 md:px-7">
        <Group header="Applicant Case Profile">
          <Field label="Destination">
            <select
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="w-full bg-transparent text-[15px] font-medium text-[#007aff] outline-none"
            >
              {DESTINATIONS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </Field>
          <Field label="Visa type">
            <select
              value={visaType}
              onChange={(e) => setVisaType(e.target.value)}
              className="w-full bg-transparent text-[15px] font-medium text-[#007aff] outline-none"
            >
              {VISA_TYPES.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </Field>
          <div className="px-4 py-3">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder="Describe occupation, salary/business income, bank balance & recent large deposits, travel history, family/property ties, previous refusals (paste refusal letter text if any)…"
              className="w-full resize-y bg-transparent text-[15px] leading-relaxed outline-none placeholder:text-label3"
            />
          </div>
        </Group>

        {/* Document Upload */}
        <div className="mb-6">
          <div className="mb-1.5 px-2 text-[13px] uppercase text-label2">Supporting Documents</div>
          <div className="lg-panel rounded-[20px] p-4">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="press flex w-full flex-col items-center justify-center gap-2 rounded-[16px] border border-dashed border-sep bg-fill/50 py-6 text-center transition-colors hover:bg-fill"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#007aff]/12 text-[#007aff]">
                <Upload size={20} />
              </span>
              <div className="text-[14.5px] font-semibold">Tap to upload documents</div>
              <div className="text-[12px] text-label2">Passport, bank statement, ITR/TIN, refusal letter, NOC, invitation (txt, md, csv, json, pdf, images)</div>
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

            {docs.length > 0 && (
              <div className="mt-3 space-y-2">
                {docs.map((d, i) => (
                  <div key={`${d.name}-${i}`} className="flex items-center gap-2.5 rounded-[12px] bg-surface px-3 py-2 shadow-sm">
                    <FileText size={16} className="shrink-0 text-[#007aff]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium">{d.name}</div>
                      <div className="text-[11.5px] text-label2">{Math.max(1, Math.round(d.size / 1024))} KB · {d.type}</div>
                    </div>
                    <button
                      onClick={() => setDocs((prev) => prev.filter((_, j) => j !== i))}
                      className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill text-label2"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <button
          onClick={analyze}
          disabled={busy}
          className="press mb-8 flex w-full items-center justify-center gap-2 rounded-[16px] bg-gradient-to-r from-[#007aff] to-[#5e5ce6] py-3.5 text-[16px] font-semibold text-white shadow-[0_10px_28px_rgba(0,122,255,.35)] disabled:opacity-50"
        >
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
          {busy ? "Analyzing case with AI Gateway…" : "Analyze Case & Suggest Next Steps"}
        </button>

        {/* Result */}
        {result && (
          <div className="fade-up space-y-4">
            <div className={cn("rounded-[22px] border p-5", verdictColor)}>
              <div className="flex flex-wrap items-center gap-2.5">
                {result.verdict === "GREEN" ? (
                  <CheckCircle2 size={24} />
                ) : result.verdict === "RED" ? (
                  <ShieldAlert size={24} />
                ) : (
                  <AlertTriangle size={24} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[19px] font-bold tracking-tight">
                    Verdict: {result.verdict} · {result.case_id}
                  </div>
                  <div className="text-[12.5px] opacity-85">
                    Fixable in: <b>{result.fixable_in}</b> · {result.escalate_to_human ? "Human review required" : "Standard workflow"} · {result.model_used}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[14.5px] leading-relaxed text-label">{result.summary}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={sendToVisaChat}
                  className="press flex items-center gap-1.5 rounded-full bg-[#007aff] px-4 py-2 text-[13px] font-semibold text-white"
                >
                  <MessageSquare size={14} /> Open in Visa Agent
                </button>
                <button
                  onClick={exportPdf}
                  className="press lg-pill flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold text-label"
                >
                  <FileDown size={14} /> Export PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="lg-panel rounded-[20px] p-4">
                <div className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-label2">Key Details Identified</div>
                <ul className="space-y-1.5 text-[13.5px]">
                  {(result.key_details.length ? result.key_details : ["No extra details extracted"]).map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#007aff]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg-panel rounded-[20px] p-4">
                <div className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-label2">Blockers & Refusal Codes</div>
                {result.refusal_codes.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {result.refusal_codes.map((c, i) => (
                      <span key={i} className="rounded-full bg-[#ff3b30]/12 px-2.5 py-0.5 text-[11.5px] font-semibold text-[#ff3b30]">{c}</span>
                    ))}
                  </div>
                )}
                <ul className="space-y-1.5 text-[13.5px]">
                  {(result.blockers.length ? result.blockers : ["No critical blockers identified"]).map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff9500]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {result.document_checks.length > 0 && (
              <div className="lg-panel rounded-[20px] p-4">
                <div className="mb-2.5 text-[13px] font-semibold uppercase tracking-wide text-label2">Document Forensics Check</div>
                <div className="space-y-2">
                  {result.document_checks.map((dc, i) => (
                    <div key={i} className="rounded-[14px] bg-surface p-3 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold">{dc.doc_name}</span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-bold",
                            dc.status === "OK"
                              ? "bg-[#34c759]/12 text-[#34c759]"
                              : dc.status === "FAIL"
                                ? "bg-[#ff3b30]/12 text-[#ff3b30]"
                                : "bg-[#ff9500]/12 text-[#ff9500]",
                          )}
                        >
                          {dc.status}
                        </span>
                      </div>
                      {dc.issues.length > 0 && (
                        <div className="mt-1 text-[12.5px] text-label2">{dc.issues.join(" · ")}</div>
                      )}
                      <div className="mt-1 text-[12.5px] text-[#007aff]">Fix: {dc.remedy}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="lg-panel rounded-[20px] p-4">
              <div className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-label2">Personalized Next Steps</div>
              <div className="space-y-2">
                {result.next_steps.map((step, i) => (
                  <div key={i} className="flex items-start gap-2.5 text-[14px]">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#007aff]/12 text-[12px] font-bold text-[#007aff]">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{step}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-start gap-2 rounded-[14px] bg-fill p-3 text-[13px]">
                <ArrowRight size={15} className="mt-0.5 shrink-0 text-[#5e5ce6]" />
                <div>
                  <span className="font-semibold">Route Recommendation: </span>
                  {result.route_recommendation}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
