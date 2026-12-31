// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import {
  Globe,
  FileText,
  FileDown,
  FileType2,
  Paperclip,
  MessageSquare,
  ExternalLink,
  Eye,
  Sparkles,
  Image as ImageIcon,
  Layers,
  Cloud,
  Check,
  ClipboardCheck,
  CloudUpload,
  Download,
  BarChart3,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useStore, useRuntime, PRIMARY_BOT_ID } from "../lib/store";
import { COUNTRY_CHECKLISTS, CHECKLIST_KEY, loadChecklists } from "../lib/checklists";
import { pdfFromMarkdown, docFromMarkdown } from "../lib/pdf";
import { driveUploadText } from "../lib/google";
import { getGoogleToken } from "../lib/google-auth";
import { MenuButton } from "./ui";
import PdfPreviewSheet, { type PdfPreviewPayload } from "./PdfPreviewSheet";
import VisaAnalyticsChart from "./VisaAnalyticsChart";
import WorkspaceView from "./WorkspaceView";
import { cn } from "../utils/cn";

const COUNTRY_MATCHERS: Record<string, { bn: string; regex: RegExp; portal: string }> = {
  au: {
    bn: "অস্ট্রেলিয়া",
    regex: /austra|aussie|immi\.homeaffairs|subclass\s*(482|186|494|500|600|407|408)|অস্ট্রেল/i,
    portal: "https://immi.homeaffairs.gov.au",
  },
  rs: {
    bn: "সার্বিয়া",
    regex: /serb|mfa\.gov\.rs|belgrade|সার্বি/i,
    portal: "https://mfa.gov.rs",
  },
  ru: {
    bn: "রাশিয়া",
    regex: /russi|kdmid|moscow|রাশি/i,
    portal: "https://evisa.kdmid.ru",
  },
  tr: {
    bn: "তুরস্ক",
    regex: /turk|türkiy|istanbul|ankara|তুরস্ক/i,
    portal: "https://www.evisa.gov.tr/en/",
  },
  sg: {
    bn: "সিঙ্গাপুর",
    regex: /singap|mom\.gov\.sg|s\s*pass|ep\b|employment pass|সিঙ্গাপ/i,
    portal: "https://www.mom.gov.sg",
  },
  my: {
    bn: "মালয়েশিয়া",
    regex: /malays|esd\.imi|kuala lumpur|মালয়েশ/i,
    portal: "https://esd.imi.gov.my",
  },
  sa: {
    bn: "সৌদি আরব",
    regex: /saudi|ksa|mofa\.gov\.sa|qiwa|musaned|সৌদি/i,
    portal: "https://visa.mofa.gov.sa",
  },
  bh: {
    bn: "বাহরাইন",
    regex: /bahra|evisa\.gov\.bh|lmra|manama|বাহরাই/i,
    portal: "https://www.evisa.gov.bh",
  },
};

function detectCountryId(text: string): string | null {
  for (const [id, meta] of Object.entries(COUNTRY_MATCHERS)) {
    if (meta.regex.test(text)) return id;
  }
  return null;
}

export default function VisaHubView({
  onJumpToChat,
}: {
  onJumpToChat: (botId: string, prompt?: string) => void;
}) {
  const profiles = useStore((s) => s.settings.browserProfiles ?? []);
  const threads = useStore((s) => s.threads ?? {});
  const artifacts = useStore((s) => s.settings.artifacts ?? []);
  const bots = useStore((s) => s.bots ?? []);
  const setRT = useRuntime((s) => s.set);
  const showToast = useRuntime((s) => s.showToast);

  const [selected, setSelected] = useState<string>("all");
  const [subTab, setSubTab] = useState<"all" | "files" | "chats" | "analytics" | "google">("all");
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewPayload | null>(null);
  const [savingDriveId, setSavingDriveId] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, Record<string, boolean>>>({});

  useEffect(() => {
    setChecks(loadChecklists());
  }, []);

  const toggleCheck = (countryId: string, item: string) => {
    setChecks((prev) => {
      const next = {
        ...prev,
        [countryId]: {
          ...(prev[countryId] ?? {}),
          [item]: !prev[countryId]?.[item],
        },
      };
      try {
        localStorage.setItem(CHECKLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const saveToDrive = async (doc: { id: string; title: string; markdown: string; country: string }) => {
    const token = getGoogleToken();
    if (!token) {
      setSubTab("google");
      showToast("প্রথমে Google Drive কানেক্ট করুন");
      return;
    }
    setSavingDriveId(doc.id);
    try {
      const safeName = `${doc.country.replace(/[^\w\s-]/g, "").trim() || "VisaHOBe"} - ${doc.title}`.slice(0, 90) + ".md";
      await driveUploadText(token, safeName, doc.markdown, "text/markdown");
      showToast("Google Drive-এ সেভ হয়েছে");
    } catch (e: any) {
      showToast(e?.message || "Drive upload failed");
    } finally {
      setSavingDriveId(null);
    }
  };

  const exportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      brand: "VisaHOBe PTE. LTD.",
      checklists: checks,
      artifacts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `visahobe-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Backup exported");
  };

  const organized = useMemo(() => {
    const itemsByCountry: Record<
      string,
      {
        chats: {
          id: string;
          botId: string;
          botName: string;
          prompt: string;
          reply: string;
          time: number;
          verdict?: "GREEN" | "AMBER" | "RED";
        }[];
        docs: {
          id: string;
          title: string;
          markdown: string;
          kind: "pdf" | "artifact" | "doc";
          time: number;
          link?: string;
        }[];
        uploads: {
          id: string;
          name: string;
          size: number;
          kind: string;
          previewUrl?: string;
          time: number;
        }[];
      }
    > = {};

    const ensure = (id: string) => {
      if (!itemsByCountry[id]) itemsByCountry[id] = { chats: [], docs: [], uploads: [] };
      return itemsByCountry[id];
    };

    for (const p of profiles) ensure(p.id);
    ensure("general");

    // Walk every thread and assign each Q/A pair, PDF step, and attachment by detected country
    for (const [botId, msgs] of Object.entries(threads)) {
      const botName = bots.find((b) => b.id === botId)?.name ?? "VisaHOBe Agent";
      let lastCountry = "general";
      let pendingUser: any = null;

      for (const m of msgs ?? []) {
        if (m.role === "user") {
          const hit = detectCountryId(m.content || "");
          if (hit) lastCountry = hit;
          pendingUser = m;

          if (m.attachments?.length) {
            for (const att of m.attachments) {
              ensure(lastCountry).uploads.push({
                id: `${m.id}-${att.name}`,
                name: att.name,
                size: att.size,
                kind: att.kind || "file",
                previewUrl: att.previewUrl,
                time: m.time,
              });
            }
          }
        } else if (m.role === "assistant") {
          const hit = detectCountryId((pendingUser?.content || "") + " " + (m.content || ""));
          const cid = hit || lastCountry;
          lastCountry = cid;

          const verdictMatch = (m.content || "").match(/\b(GREEN|AMBER|RED)\b/);
          if (m.content?.trim()) {
            ensure(cid).chats.push({
              id: m.id,
              botId,
              botName,
              prompt: pendingUser?.content || "Visa Assessment",
              reply: m.content,
              time: m.time,
              verdict: verdictMatch ? (verdictMatch[1] as any) : undefined,
            });
          }

          for (const st of m.steps ?? []) {
            if (st.tool === "pdf" && (st.markdown || m.content)) {
              ensure(cid).docs.push({
                id: st.id,
                title: st.detail || st.label.replace(/^Generated PDF\s*·\s*/i, "") || "Visa PDF Pack",
                markdown: st.markdown || m.content,
                kind: "pdf",
                time: m.time,
                link: st.link,
              });
            }
          }
          pendingUser = null;
        }
      }
    }

    // Walk saved artifacts
    for (const art of artifacts) {
      if (!art?.content && art?.kind !== "image") continue;
      const cid = detectCountryId(`${art.title || ""} ${art.content || ""}`) || "general";
      if (art.kind === "image") {
        ensure(cid).uploads.push({
          id: art.id,
          name: art.title || "Generated visual",
          size: 0,
          kind: "image",
          previewUrl: art.content,
          time: art.createdAt || Date.now(),
        });
      } else {
        ensure(cid).docs.push({
          id: art.id,
          title: art.title || "Saved Document",
          markdown: art.content || "",
          kind: "artifact",
          time: art.createdAt || Date.now(),
        });
      }
    }

    return itemsByCountry;
  }, [profiles, threads, artifacts, bots]);

  const activeProfile = profiles.find((p) => p.id === selected);

  const viewBuckets = useMemo(() => {
    const keys = selected === "all" ? [...profiles.map((p) => p.id), "general"] : [selected];
    const chats: any[] = [];
    const docs: any[] = [];
    const uploads: any[] = [];
    for (const k of keys) {
      const b = organized[k];
      if (!b) continue;
      const pMeta = profiles.find((p) => p.id === k);
      const cLabel = pMeta ? `${pMeta.flag || ""} ${pMeta.name}` : "General";
      b.chats.forEach((x) => chats.push({ ...x, country: cLabel }));
      b.docs.forEach((x) => docs.push({ ...x, country: cLabel }));
      b.uploads.forEach((x) => uploads.push({ ...x, country: cLabel }));
    }
    return {
      chats: chats.sort((a, b) => b.time - a.time),
      docs: docs.sort((a, b) => b.time - a.time),
      uploads: uploads.sort((a, b) => b.time - a.time),
    };
  }, [organized, selected, profiles]);

  const openPortal = (id: string, url: string) => {
    useStore.getState().setSettings((s) => ({ ...s, activeBrowserProfileId: id }));
    setRT({
      browser: {
        botId: PRIMARY_BOT_ID,
        botName: "VisaHOBe Agent",
        url,
        label: "Official portal",
        loading: false,
      },
      computerFull: true,
      rightTab: "computer",
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Glossy Header */}
      <header className="lg-bar pt-safe z-10 shrink-0">
        <div className="mx-auto flex h-[56px] max-w-[980px] items-center gap-2.5 px-3.5 md:h-[62px] md:px-6">
          <MenuButton />
          <div className="min-w-0 flex-1">
            <h1 className="font-display truncate text-[18px] font-bold tracking-tight text-label md:text-[20px]">
              Visa Hub
            </h1>
          </div>
          <button
            type="button"
            onClick={exportBackup}
            title="Backup checklists & artifacts"
            aria-label="Backup checklists and artifacts"
            className="press lg-pill flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-label2 hover:text-label"
          >
            <Download size={15} />
          </button>
          <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto rounded-full bg-fill/65 p-1">
            {(
              [
                ["all", "All"],
                ["files", "PDFs"],
                ["chats", "Chats"],
                ["analytics", "Analytics"],
                ["google", "Drive/Mail"],
              ] as const
            ).map(([id, label]) => {
              const active = subTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSubTab(id)}
                  className={cn(
                    "press relative h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold transition-colors",
                    active ? "text-white" : "text-label2 hover:text-label",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="visahub-tab-pill"
                      transition={{ type: "spring", stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[#0a84ff] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3.5 pb-12 sm:px-6">
        <AnimatePresence mode="wait" initial={false}>
          {subTab === "google" ? (
            <motion.div
              key="google"
              initial={{ opacity: 0, y: 10, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto max-w-[780px]"
            >
              <div className="mb-3 flex items-center gap-2">
                <Cloud size={15} className="text-[#4285f4]" />
                <span className="font-display text-[14px] font-bold">Google Drive, Gmail & Docs</span>
              </div>
              <WorkspaceView compact />
            </motion.div>
          ) : subTab === "analytics" ? (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, y: 10, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto max-w-[860px] space-y-4"
            >
              <div className="flex items-center gap-2">
                <BarChart3 size={15} className="text-[#0a84ff]" />
                <span className="font-display text-[14.5px] font-bold text-label">
                  Visa Success Rates & Application Progress
                </span>
              </div>
              <VisaAnalyticsChart
                checksProp={checks}
                organized={organized}
                onSelectCountry={(countryId) => {
                  setSelected(countryId);
                  setSubTab("all");
                }}
                onJumpToChat={onJumpToChat}
              />
            </motion.div>
          ) : (
            <motion.div
              key={`hub-${subTab}`}
              initial={{ opacity: 0, y: 10, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto max-w-[960px] space-y-5"
            >
            {/* Country Filter Strip */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelected("all")}
                className={cn(
                  "press flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-all",
                  selected === "all"
                    ? "bg-[#0a84ff] text-white shadow-[0_4px_14px_rgba(10,132,255,.3)]"
                    : "lg-pill text-label",
                )}
              >
                <Globe size={13} /> সব দেশ
              </button>
              {profiles.map((p) => {
                const count =
                  (organized[p.id]?.chats.length ?? 0) +
                  (organized[p.id]?.docs.length ?? 0) +
                  (organized[p.id]?.uploads.length ?? 0);
                const active = selected === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelected(p.id)}
                    className={cn(
                      "press flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-all",
                      active
                        ? "text-white shadow-md"
                        : "lg-pill text-label hover:text-[#0a84ff]",
                    )}
                    style={active ? { background: p.color } : undefined}
                  >
                    <span className="text-[14px] leading-none">{p.flag}</span>
                    <span>{COUNTRY_MATCHERS[p.id]?.bn || p.name}</span>
                    {count > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 text-[10px] font-bold",
                          active ? "bg-white/25 text-white" : "bg-fill text-label2",
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Country Quick Actions */}
            {activeProfile && (
              <div className="flex flex-wrap items-center gap-2 rounded-[20px] border border-sep/50 bg-[var(--surface)]/45 px-4 py-3 backdrop-blur-md">
                <span className="text-[24px] leading-none">{activeProfile.flag}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-[15px] font-extrabold text-label">
                    {activeProfile.name} · {COUNTRY_MATCHERS[activeProfile.id]?.bn}
                  </div>
                  <div className="truncate text-[11.5px] text-label2">{activeProfile.note}</div>
                </div>
                <button
                  type="button"
                  onClick={() => openPortal(activeProfile.id, activeProfile.portalUrl)}
                  className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-fill/85 px-3 text-[11.5px] font-semibold text-label hover:text-[#0a84ff]"
                >
                  <ExternalLink size={12.5} /> Portal
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onJumpToChat(
                      PRIMARY_BOT_ID,
                      `${activeProfile.name} Work Visa ও অফিসিয়াল পোর্টাল (${activeProfile.note}) সম্পর্কে পূর্ণ গাইড ও PDF চেকলিস্ট তৈরি করো।`,
                    )
                  }
                  className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0a84ff] px-3.5 text-[11.5px] font-semibold text-white shadow-[0_4px_14px_rgba(10,132,255,.32)]"
                >
                  <Sparkles size={12.5} /> Ask VisaHOBe
                </button>
              </div>
            )}

            {/* Selected Country Interactive Document Checklist Tracker */}
            {activeProfile && COUNTRY_CHECKLISTS[activeProfile.id] && (() => {
              const items = COUNTRY_CHECKLISTS[activeProfile.id];
              const doneMap = checks[activeProfile.id] ?? {};
              const doneCount = items.filter((it) => doneMap[it]).length;
              const pct = Math.round((doneCount / items.length) * 100);
              const missing = items.filter((it) => !doneMap[it]);
              return (
                <section className="rounded-[20px] border border-sep/50 bg-[var(--surface)]/58 p-4 backdrop-blur-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck size={15} className="text-[#1a73e8]" />
                      <span className="text-[13px] font-semibold text-label">
                        Document Checklist · {doneCount}/{items.length}
                      </span>
                      <span className="rounded-full bg-[#e8f0fe] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[#1a56db] dark:bg-[#1a73e8]/22 dark:text-[#8ab4f8]">
                        {pct}%
                      </span>
                    </div>
                    {missing.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToChat(
                            PRIMARY_BOT_ID,
                            `${activeProfile.name} Work Visa-র জন্য আমার এই কাগজগুলো এখনো বাকি আছে: ${missing.join(", ")}। প্রতিটি কীভাবে দ্রুত প্রস্তুত ও যাচাই করব বিস্তারিত বলো।`,
                          )
                        }
                        className="press inline-flex h-7 items-center gap-1 rounded-full bg-[#0a84ff]/12 px-2.5 text-[11px] font-semibold text-[#0a84ff]"
                      >
                        <Sparkles size={11.5} /> Assess Missing
                      </button>
                    )}
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-fill">
                    <motion.div
                      initial={false}
                      animate={{ width: `${pct}%` }}
                      transition={{ type: "spring", stiffness: 300, damping: 32 }}
                      className="h-full rounded-full bg-gradient-to-r from-[#0a84ff] to-[#34c759]"
                    />
                  </div>
                  <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                    {items.map((item) => {
                      const done = !!doneMap[item];
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleCheck(activeProfile.id, item)}
                          className={cn(
                            "press flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[12px] transition-colors",
                            done
                              ? "border-[#34c759]/25 bg-[#34c759]/8 text-label2 line-through"
                              : "border-sep/45 bg-white/60 text-label hover:bg-white/85 dark:bg-white/[0.04]",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-4 w-4 shrink-0 items-center justify-center rounded-md border",
                              done
                                ? "border-[#34c759] bg-[#34c759] text-white"
                                : "border-black/20 bg-white dark:border-white/25 dark:bg-transparent",
                            )}
                          >
                            {done && <Check size={11} strokeWidth={3} />}
                          </span>
                          <span className="truncate">{item}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {/* Empty State */}
            {viewBuckets.docs.length === 0 &&
              viewBuckets.uploads.length === 0 &&
              viewBuckets.chats.length === 0 && (
                <div className="flex min-h-[38vh] flex-col items-center justify-center text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0a84ff]/12 text-[#0a84ff]">
                    <Layers size={22} />
                  </span>
                  <div className="mt-3 text-[14.5px] font-bold text-label">
                    এখনো এই দেশের কোনো ফাইল বা চ্যাট নেই
                  </div>
                  <p className="mt-1 max-w-[300px] text-[12.5px] text-label2">
                    চ্যাটে কোনো দেশ নিয়ে কথা বললে বা PDF/ছবি তৈরি করলে তা স্বয়ংক্রিয়ভাবে এখানে দেশ অনুযায়ী গুছিয়ে থাকবে।
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToChat(
                        PRIMARY_BOT_ID,
                        activeProfile
                          ? `${activeProfile.name} ওয়ার্ক ভিসার পূর্ণ তথ্য, প্রয়োজনীয় কাগজপত্র ও চেকলিস্ট দাও।`
                          : "আমাদের ৮টি দেশের ওয়ার্ক ভিসার তুলনামূলক টেবিল তৈরি করো।",
                      )
                    }
                    className="press mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0a84ff] px-4 text-[12.5px] font-semibold text-white shadow-md"
                  >
                    <Sparkles size={13} /> নতুন চ্যাট শুরু করুন
                  </button>
                </div>
              )}

            {/* PDFs & Documents */}
            {(subTab === "all" || subTab === "files") && viewBuckets.docs.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-label2">
                  <FileText size={13} className="text-[#ff3b30]" />
                  <span>PDFs & Artifacts · {viewBuckets.docs.length}</span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {viewBuckets.docs.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-col justify-between gap-2.5 rounded-[20px] border border-sep/45 bg-[var(--surface)]/55 p-3.5 backdrop-blur-md transition-colors hover:bg-[var(--surface)]/75"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff3b30] to-[#ff6961] text-[10px] font-black text-white shadow-sm">
                          {d.kind === "pdf" ? "PDF" : "DOC"}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13.5px] font-bold text-label">
                            {d.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-label2">
                            {d.country} · {new Date(d.time).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPdfPreview({
                              title: d.title,
                              markdown: d.markdown,
                              country: d.country,
                            })
                          }
                          className="press inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-full bg-[#0a84ff] px-2.5 text-[11px] font-semibold text-white"
                        >
                          <Eye size={12} /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            pdfFromMarkdown(d.title, d.markdown);
                            showToast("PDF ডাউনলোড হয়েছে");
                          }}
                          className="press inline-flex h-7 items-center gap-1 rounded-full bg-fill/80 px-2.5 text-[11px] font-semibold text-label"
                        >
                          <FileDown size={11.5} /> PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            docFromMarkdown(d.title, d.markdown);
                            showToast("DOC ডাউনলোড হয়েছে");
                          }}
                          className="press inline-flex h-7 items-center gap-1 rounded-full bg-[#5e5ce6]/12 px-2.5 text-[11px] font-semibold text-[#5e5ce6]"
                        >
                          <FileType2 size={11.5} /> DOC
                        </button>
                        <button
                          type="button"
                          disabled={savingDriveId === d.id}
                          onClick={() => saveToDrive(d)}
                          title="Save to Google Drive"
                          className="press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#34a853]/12 text-[#1e7e34] disabled:opacity-50 dark:text-[#66bb6a]"
                        >
                          <CloudUpload size={12.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Uploaded Files & Images */}
            {(subTab === "all" || subTab === "files") && viewBuckets.uploads.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-label2">
                  <Paperclip size={13} className="text-[#0a84ff]" />
                  <span>Uploaded & Visual Files · {viewBuckets.uploads.length}</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {viewBuckets.uploads.map((u) => (
                    <div
                      key={u.id}
                      className="overflow-hidden rounded-[18px] border border-sep/45 bg-[var(--surface)]/55 backdrop-blur-md"
                    >
                      {u.previewUrl ? (
                        <img
                          src={u.previewUrl}
                          alt={u.name}
                          className="aspect-[4/3] w-full object-cover"
                        />
                      ) : (
                        <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#0a84ff]/8 text-[#0a84ff]">
                          {u.kind === "image" ? <ImageIcon size={24} /> : <FileText size={24} />}
                        </div>
                      )}
                      <div className="p-2.5">
                        <div className="truncate text-[12px] font-semibold text-label">{u.name}</div>
                        <div className="text-[10px] text-label2">
                          {u.country} {u.size ? `· ${Math.max(1, Math.ceil(u.size / 1024))} KB` : ""}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Country-Wise Chat Assessments */}
            {(subTab === "all" || subTab === "chats") && viewBuckets.chats.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-label2">
                  <MessageSquare size={13} className="text-[#34c759]" />
                  <span>Chat Assessments · {viewBuckets.chats.length}</span>
                </div>
                <div className="divide-y divide-sep/45 overflow-hidden rounded-[20px] border border-sep/40 bg-[var(--surface)]/45 backdrop-blur-md">
                  {viewBuckets.chats.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-[var(--surface)]/65"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#0a84ff]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#0a84ff]">
                          {c.country}
                        </span>
                        {c.verdict && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold",
                              c.verdict === "GREEN"
                                ? "bg-[#34c759]/15 text-[#1d7a36] dark:text-[#30d158]"
                                : c.verdict === "RED"
                                  ? "bg-[#ff3b30]/15 text-[#c4271d] dark:text-[#ff6961]"
                                  : "bg-[#ff9500]/15 text-[#c76a00] dark:text-[#ffb340]",
                            )}
                          >
                            {c.verdict}
                          </span>
                        )}
                        <span className="ml-auto text-[10.5px] text-label3">
                          {new Date(c.time).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="truncate text-[13.5px] font-bold text-label">{c.prompt}</div>
                      <div className="line-clamp-2 text-[12px] leading-relaxed text-label2">
                        {c.reply.replace(/[#*`>|_[\]]/g, " ")}
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPdfPreview({
                              title: c.prompt.slice(0, 60),
                              markdown: c.reply,
                              country: c.country,
                            })
                          }
                          className="press inline-flex items-center gap-1 rounded-full bg-fill/80 px-2.5 py-1 text-[11px] font-semibold text-label hover:text-[#0a84ff]"
                        >
                          <Eye size={11.5} /> Preview PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => onJumpToChat(c.botId)}
                          className="press inline-flex items-center gap-1 rounded-full bg-[#0a84ff]/10 px-2.5 py-1 text-[11px] font-semibold text-[#0a84ff]"
                        >
                          <MessageSquare size={11.5} /> Open Chat
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <PdfPreviewSheet
        data={pdfPreview}
        onClose={() => setPdfPreview(null)}
        onToast={showToast}
      />
    </div>
  );
}
