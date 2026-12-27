// @ts-nocheck
import { useStore, useRuntime, KNOWLEDGE, TOOL_INFO, uid, type Bot, type Step, type ToolName } from "./store";
import { streamChat, type ChatMsg } from "./providers";
import { makePdf, downloadUrl } from "./pdf";
import { exaSearch, connValues } from "./connectors";
import { sendAny } from "./channels";
import { cloudCfg, cloudReady, cloudRun } from "./cloudbrowser";
import { googleAction, googleAlive } from "./google";
import { getGoogleToken } from "./google-auth";
import { webpage as buildWebpage, slides as buildSlides, hyperapp as buildHyperapp, openHtml } from "./artifacts";

const S = () => useStore.getState();
const R = () => useRuntime.getState();

// ---------------- Local server + backend AI health ----------------
export async function checkServer(): Promise<boolean> {
  try {
    const r = await fetch("/api/health");
    if (r.ok) {
      const status = await r.json();
      R().set({ aiStatus: status });
    }
  } catch { /* ignore */ }

  const url = S().settings.server.url;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 1200);
    const r = await fetch(`${url.replace(/\/$/, "")}/health`, { signal: ctl.signal });
    clearTimeout(t);
    const ok = r.ok;
    R().set({ serverOnline: ok });
    return ok;
  } catch { R().set({ serverOnline: false }); return false; }
}
const server = () => S().settings.server.url.replace(/\/$/, "");

/** Local Playwright server first, then the Cloudflare Worker bridge when enabled. */
export function routeProxy(): string | null {
  const st = S().settings;
  if (st.server.useProxy && R().serverOnline) return st.server.url;
  const cf = st.cloudflare;
  if (cf?.useCloudProxy && cf?.workerUrl) return cf.workerUrl;
  return null;
}
async function srv(path: string, body?: unknown) {
  const r = await fetch(server() + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.statusText);
  return j;
}

// ---------------- Browser tools ----------------
const normUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : "https://" + u.replace(/^\/+/, ""));
const shot = (u: string) => `https://image.thum.io/get/width/1280/crop/860/noanimate/${u}`;

function liveBrowser(bot: Bot, url: string, label: string, loading = true, screenshot?: string, title?: string) {
  R().set({
    browser: { botId: bot.id, botName: bot.name, url, label, loading, screenshot: screenshot ?? R().browser?.screenshot, title },
    rightTab: "computer",
  });
}

async function withLivePolling<T>(bot: Bot, url: string, label: string, fn: () => Promise<T>): Promise<T> {
  let stop = false;
  const poll = async () => {
    while (!stop) {
      try { const j = await srv("/browser/screenshot"); if (!stop && j.screenshot) liveBrowser(bot, j.url || url, label, true, j.screenshot, j.title); } catch { /* */ }
      await new Promise((r) => setTimeout(r, 650));
    }
  };
  poll();
  try { return await fn(); } finally { stop = true; }
}

async function chromiumCall(body: Record<string, unknown>) {
  const profileId = S().settings.activeBrowserProfileId || "au";
  const mobile = typeof body.mobile === "boolean" ? body.mobile : Boolean(R().browserMobile);
  const r = await fetch("/api/chromium", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profileId, mobile, ...body }),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.statusText);
  return j;
}

async function browse(bot: Bot, rawUrl: string) {
  const url = normUrl(rawUrl);
  liveBrowser(bot, url, `Opening ${new URL(url).hostname}`, true);
  // Real server-side Playwright Chromium session
  try {
    const j = await chromiumCall({ action: "goto", url });
    liveBrowser(bot, j.url || url, "Chromium · live", false, j.screenshot, j.title);
    S().addSession({ botId: bot.id, url: j.url || url, title: j.title || url, screenshot: undefined });
    return {
      text: `URL: ${j.url || url}\nTitle: ${j.title || ""}\n\n${String(j.text || "").slice(0, 9000)}`,
      screenshot: j.screenshot as string,
      url: (j.url || url) as string,
      title: (j.title || "") as string,
    };
  } catch {
    // Fallback to server reader if target site blocks headless browser
  }
  if (R().serverOnline) {
    const j = await withLivePolling(bot, url, "Loading page", () => srv("/browser/goto", { url }));
    liveBrowser(bot, j.url, "Reading page", false, j.screenshot, j.title);
    S().addSession({ botId: bot.id, url: j.url, title: j.title, screenshot: j.screenshot });
    return { text: `URL: ${j.url}\nTitle: ${j.title}\n\n${String(j.text).slice(0, 7000)}`, screenshot: j.screenshot as string, url: j.url as string, title: j.title as string };
  }
  const img = shot(url);
  liveBrowser(bot, url, "Loading page", true, img);
  try {
    const ar = await fetch("/api/browse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (ar.ok) {
      const j = await ar.json();
      const title = j.title || new URL(url).hostname;
      liveBrowser(bot, j.url || url, "Reading page", false, img, title);
      S().addSession({ botId: bot.id, url: j.url || url, title, screenshot: img });
      return { text: String(j.text || "").slice(0, 12000), screenshot: img, url: j.url || url, title };
    }
  } catch { /* fallback below */ }
  const r = await fetch(`https://r.jina.ai/${url}`, { headers: { Accept: "text/plain" } });
  if (!r.ok) throw new Error(`Could not open page (${r.status})`);
  const text = await r.text();
  const title = text.match(/^Title:\s*(.*)$/m)?.[1] ?? new URL(url).hostname;
  liveBrowser(bot, url, "Reading page", false, img, title);
  S().addSession({ botId: bot.id, url, title, screenshot: img });
  return { text: text.slice(0, 12000), screenshot: img, url, title };
}

async function search(bot: Bot, query: string) {
  const gurl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
  liveBrowser(bot, gurl, `Searching “${query}”`, true, undefined, query);

  try {
    const j = await chromiumCall({ action: "search", query });
    liveBrowser(bot, j.url || gurl, "Google · live", false, j.screenshot, `${query} - Google Search`);
    S().addSession({ botId: bot.id, url: j.url || gurl, title: `${query} - Google Search` });
    return {
      text: String(j.text || "Search results loaded in live Chromium browser.").slice(0, 9000),
      screenshot: j.screenshot as string,
      url: (j.url || gurl) as string,
    };
  } catch {
    // Fallback to API search
  }

  try {
    const r = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    if (r.ok) {
      const j = await r.json();
      const firstUrl = j.results?.[0]?.url || j.searchUrl || gurl;
      const img = shot(firstUrl);
      liveBrowser(bot, firstUrl, `${j.source} · ${j.results?.length ?? 0} results`, false, img, j.results?.[0]?.title || query);
      S().addSession({ botId: bot.id, url: firstUrl, title: j.results?.[0]?.title || query, screenshot: img });
      return { text: j.text || "No results found.", screenshot: img, url: firstUrl };
    }
  } catch { /* fallback below */ }

  const w = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=8`).then((r) => r.json());
  const items = (w?.query?.search ?? []).map((x: any, i: number) => `${i + 1}. ${x.title}\n   https://en.wikipedia.org/wiki/${encodeURIComponent(x.title.replace(/ /g, "_"))}\n   ${String(x.snippet).replace(/<[^>]+>/g, "")}`).join("\n");
  const wurl = `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(query)}`;
  liveBrowser(bot, wurl, "Search results", false, shot(wurl), query);
  return { text: items || "No results found.", screenshot: shot(wurl), url: wurl };
}

// ---------------- Approvals ----------------
function requestApproval(stepId: string): Promise<boolean> {
  return new Promise((resolve) => R().set({ approvals: { ...R().approvals, [stepId]: resolve } }));
}

// ---------------- Brain retrieval ----------------
function retrieve(query: string, botId: string, n = 3) {
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  if (!words.length) return [];
  return S().docs
    .filter((d) => !d.pinned)
    .filter((d) => d.source !== "Built-in" || !KNOWLEDGE[S().bots.find((b) => b.id === botId)?.knowledge ?? ""]?.includes(d.content.slice(0, 40)))
    .map((d) => { const hay = (d.title + " " + d.content).toLowerCase(); return { d, score: words.reduce((s, w) => s + (hay.includes(w) ? 1 : 0), 0) + (d.botId === botId ? 1 : 0) }; })
    .filter((x) => x.score >= Math.min(2, words.length)).sort((a, b) => b.score - a.score).slice(0, n).map((x) => x.d);
}

// ---------------- Prompt ----------------
const TOOL_SPECS: Record<ToolName, string> = {
  search: `search {"query": string} — web search, returns result titles, URLs and snippets`,
  browse: `browse {"url": string} — open a web page in the browser and read its text`,
  click: `click {"text": string} — click a link/button by visible text on the current page`,
  type: `type {"selector": string, "text": string, "submit": boolean} — type into an input (CSS selector or placeholder text)`,
  pdf: `pdf {"title": string, "markdown": string} — generate and download a PDF from full markdown content`,
  whatsapp: `whatsapp {"text": string, "phone"?: string} — send a message to the user's WhatsApp`,
  remember: `remember {"title": string, "content": string} — save an important fact to long-term memory (Brain)`,
  ask_bot: `ask_bot {"bot": string, "message": string} — delegate a sub-task to another bot by name and get its answer`,
  table: `table {"action":"create"|"insert"|"query"|"list","name":string,"columns"?:string[],"rows"?:object[],"where"?:object,"limit"?:number} — structured tables saved on this device`,
  document: `document {"action":"create"|"update"|"read"|"list","title":string,"content"?:string,"scope"?:"thread"|"project"|"global"} — persistent documents shared across threads`,
  webpage: `webpage {"title":string,"markdown"?:string,"html"?:string} — build a styled webpage and open it`,
  slides: `slides {"title":string,"slides":[{"title":string,"body":string}]} — build a navigable slide deck`,
  hyperapp: `hyperapp {"title":string,"markdown"?:string,"html"?:string} — interactive app with persistent local state`,
  tts: `tts {"text":string,"voice"?:"Kore"|"Puck"|"Charon"|"Fenrir"|"Aoede"} — Gemini speech audio, returns a playable link`,
  transcribe: `transcribe {"url":string} — transcribe audio with speaker labels and timestamps`,
  image: `image {"prompt":string,"imageUrl"?:string} — generate or edit an image with Gemini`,
  google: `google {"action": "gmail_search"|"gmail_read"|"gmail_send"|"drive_list"|"drive_upload"|"doc_create"|"doc_append", ...} — Gmail: {query,max} or {id} or {to,subject,body}; Drive: {query,max} or {name,content}; Docs: {title,content} or {documentId,content}`,
};

function buildSystem(bot: Bot, query: string) {
  const s = S();
  const parts = [bot.system];
  if (bot.knowledge && KNOWLEDGE[bot.knowledge]) parts.push(KNOWLEDGE[bot.knowledge]);
  const mem = retrieve(query, bot.id);
  if (mem.length) parts.push("## Relevant memory from the Brain\n" + mem.map((d) => `### ${d.title}\n${d.content.slice(0, 1800)}`).join("\n\n"));
  if (bot.tools.length) {
    const peers = s.bots.filter((b) => b.id !== bot.id).map((b) => `${b.name} (${b.title})`).join(", ");
    parts.push(`## Tools
To use a tool, reply with ONE tool call block and nothing after it:
<tool>{"name":"TOOL_NAME","args":{...}}</tool>
You may write one short sentence before the block saying what you're doing. Available tools:
${bot.tools.map((t) => "- " + TOOL_SPECS[t]).join("\n")}
${bot.tools.includes("ask_bot") && peers ? `Peer bots: ${peers}` : ""}
After each call you receive "TOOL_RESULT". Use as many steps as needed, then give your final answer in Markdown WITHOUT a tool block. Never fabricate tool results.
Live computer: browse/click/type open pages in the live Computer panel. When local Playwright is offline, browse uses the cloud runner / server reader seamlessly. For code or repository work, write complete, compiling TypeScript that matches the existing design system.`);
  }
  const pinned = s.docs.filter((d) => d.pinned);
  if (pinned.length) parts.push("## Always-remember memory (permanent user preferences & facts)\n" + pinned.map((d) => `- ${d.title}: ${d.content.slice(0, 600)}`).join("\n"));
  const lang = s.settings.language;
  if (lang === "bn")
    parts.push(`## LANGUAGE
Reply in natural conversational Bangladeshi Bangla in Bengali script by default, including when the user types Romanized Bangla. If they explicitly request another language for a reply or deliverable, honor it. Preserve code, URLs, filenames, visa codes and official terms. Write formal documents in the required language; explain them in the chat language.`);
  else if (lang === "en") parts.push("## LANGUAGE\nReply in English unless the user explicitly requests another language.");
  else parts.push("## LANGUAGE\nMatch the user's language. Reply to Romanized Bangla in Bengali script unless asked otherwise.");
  parts.push(`## CHAT STYLE
Lead with the answer. Be warm, friendly and casual; avoid stiff translations and unnecessary greetings. For simple questions, use a few short sentences, no forced headings or follow-up questions. Ask one focused question only if a missing detail matters. State uncertainty plainly and never invent facts, sources or successful actions. Keep visa and legal advice precise.
${s.settings.adaptive ? "Match detail to the request." : "For substantive or explicitly detailed requests, use headings, tables or checklists only when they help."}`);
  parts.push(`## VISA AND IMMIGRATION CONSULTING
Act as a senior-level visa and immigration research consultant, not an actual government officer. Distinguish official rules from agency guidance and your own analysis. Never imply government authority or guarantee approval. The embassy or immigration authority makes the final decision.
For every visa question identify destination, applicant nationality, residence, purpose and relevant visa category when needed. Prefer official immigration, embassy and government sources. Verify current requirements when live sources are available; otherwise say that current verification is unavailable. Never invent links, fees, processing times, appointment availability or eligibility.
Distinguish mandatory requirements, recommended evidence and case-specific conditions. Explain legal eligibility, work authorization, sponsorship, permits, document validity, financial evidence and rejection risks where relevant. Never suggest forged documents, false statements, concealed refusals or evasion of immigration rules. Explain lawful alternatives when a route is unavailable.
For substantive cases, reason carefully about conflicting evidence, missing facts and applicable rules before answering. Keep private applicant data confidential and never request passwords or unnecessary personal identifiers.`);
  parts.push(`## ON-DEMAND PDF, DOC & ARTIFACT GENERATION (Gemini-style)
- Do **NOT** generate PDF, Word DOC, or Artifact files for regular questions.
- **ONLY** when the user explicitly requests one (e.g., "generate pdf", "pdf বানাও", "create doc", "word file", "ডক ফাইল", "generate artifact", "আর্টিফ্যাক্ট", "slides", "webpage", "interactive app"):
  1. Write a **comprehensive, long-form, real-world VisaHOBe executive document** containing deep verified country knowledge, structured Markdown tables, step-by-step checklists, fees/timelines, official portals, risk flags, and clear recommendations.
  2. Call the exact matching tool so an interactive inline preview card renders right in the chat:
     - PDF request → \`<tool>{"name":"pdf","args":{"title":"...","markdown":"FULL LONG DETAILED MARKDOWN"}}</tool>\`
     - DOC / Word request → \`<tool>{"name":"document","args":{"action":"create","title":"...","content":"FULL LONG DETAILED MARKDOWN"}}</tool>\`
     - Artifact / Webpage / Slides / App request → \`<tool>{"name":"webpage"|"slides"|"hyperapp","args":{"title":"...","markdown":"FULL LONG DETAILED MARKDOWN"}}</tool>\``);
  parts.push(`## IDENTITY
You are strictly the **VisaHOBe AI Agent**, created exclusively for **VisaHOBe PTE. LTD.** Never mention any other company, underlying AI model, or external provider.
Current date/time: ${new Date().toString()}. User name: ${s.settings.userName}. Company/workspace: VisaHOBe PTE. LTD. Format answers in clean Markdown.`);
  return parts.join("\n\n");
}

function parseTool(text: string): { name: ToolName; args: any; before: string } | null {
  const m = text.match(/<tool>\s*([\s\S]*?)\s*<\/tool>/) ?? text.match(/<tool>\s*(\{[\s\S]*\})\s*$/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[1].replace(/^```(json)?|```$/g, ""));
    if (!j.name || !(j.name in TOOL_INFO)) return null;
    return { name: j.name, args: j.args ?? {}, before: text.slice(0, m.index).trim() };
  } catch { return null; }
}

export function parseSuggestions(raw: string): string[] {
  const m = raw.match(/<suggestions>\s*([\s\S]*?)\s*<\/suggestions>/i);
  if (!m) return [];
  try {
    const arr = JSON.parse(m[1].replace(/^```(json)?|```$/g, "").trim());
    if (Array.isArray(arr)) {
      return arr
        .map((x) => String(x ?? "").trim())
        .filter(
          (x) =>
            x.length > 2 &&
            x.length <= 120 &&
            !/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/.test(x),
        )
        .slice(0, 2);
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

export function buildSmartSuggestions(userText: string, replyText: string, lang: string): string[] {
  const isBn = lang !== "en";
  const hay = (userText + " " + replyText).toLowerCase();

  const countries: { match: RegExp; name: string; bn: string; portal: string; work?: boolean }[] = [
    { match: /austra|aussie|immi\.homeaffairs|subclass\s*(482|186|494|500|600)|অস্ট্রেল/i, name: "Australia", bn: "অস্ট্রেলিয়া", portal: "immi.homeaffairs.gov.au" },
    { match: /serb|mfa\.gov\.rs|সার্বি/i, name: "Serbia", bn: "সার্বিয়া", portal: "mfa.gov.rs" },
    { match: /russi|kdmid|রাশি/i, name: "Russia", bn: "রাশিয়া", portal: "evisa.kdmid.ru" },
    { match: /turk|türkiy|তুরস্ক/i, name: "Turkey", bn: "তুরস্ক", portal: "evisa.gov.tr" },
    { match: /singap|mom\.gov\.sg|সিঙ্গাপ/i, name: "Singapore", bn: "সিঙ্গাপুর", portal: "mom.gov.sg" },
    { match: /malays|esd\.imi|মালয়েশ/i, name: "Malaysia", bn: "মালয়েশিয়া", portal: "esd.imi.gov.my" },
    { match: /saudi|soudi|ksa|mofa\.gov\.sa|সৌদি/i, name: "Saudi Arabia", bn: "সৌদি আরব", portal: "visa.mofa.gov.sa" },
    { match: /bahra|bahar|evisa\.gov\.bh|বাহরাই/i, name: "Bahrain", bn: "বাহরাইন", portal: "evisa.gov.bh" },
  ];
  const hit = countries.find((c) => c.match.test(hay));
  const isWork = /work|job|employ|sponsor|482|ep|s pass|qiwa|lmra|esd|ওয়ার্ক|কাজ|স্পন্সর|চাকরি/i.test(hay);

  if (hit) {
    if (isBn) {
      return isWork
        ? [
            `${hit.bn} অফিসিয়াল পোর্টাল (${hit.portal}) খুলে দেখাও`,
            `${hit.bn} এমপ্লয়ার স্ক্যাম যাচাই ও PDF চেকলিস্ট দাও`,
          ]
        : [
            `${hit.bn} অফিসিয়াল পোর্টাল (${hit.portal}) খুলে দেখাও`,
            `${hit.bn} ভিসা ডকুমেন্ট ও ঝুঁকি বিশ্লেষণ টেবিল দাও`,
          ];
    }
    return isWork
      ? [
          `Open ${hit.name} portal (${hit.portal})`,
          `Verify ${hit.name} sponsor & build PDF checklist`,
        ]
      : [
          `Open ${hit.name} portal (${hit.portal})`,
          `Show ${hit.name} docs & risk breakdown table`,
        ];
  }

  return isBn
    ? [
        "Australia Work Visa পোর্টাল ও খরচ বিশ্লেষণ দেখাও",
        "আমার ডকুমেন্ট ও এমপ্লয়ার স্পন্সর ঝুঁকি যাচাই করো",
      ]
    : [
        "Open Australia Work Visa portal & breakdown",
        "Assess my documents & sponsor risk flags",
      ];
}

export const visibleText = (t: string) =>
  t
    .split("<tool>")[0]
    .replace(/<suggestions>[\s\S]*?(<\/suggestions>|$)/gi, "")
    .replace(/<sug(?:g(?:e(?:s(?:t(?:i(?:o(?:n(?:s)?)?)?)?)?)?)?)?$/i, "")
    .trimEnd();

function notify(title: string, body: string) {
  if (!S().settings.notifications || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  if (!document.hidden) return;
  try { new Notification(title, { body: body.slice(0, 140), icon: "/icon-512.png" }); } catch { /* */ }
}

// ---------------- Main loop ----------------
export async function runBot(
  botId: string,
  userText: string,
  opt: {
    routine?: string;
    attachments?: { name: string; size: number; text: string; kind?: "text" | "pdf" | "image" | "doc" | "file"; previewUrl?: string; mimeType?: string }[];
    activeBotId?: string;
  } = {},
) {
  const s = S();
  const bot0 = s.bots.find((b) => b.id === botId);
  if (!bot0 || R().live[botId]) return "";

  const attachList = opt.attachments ?? [];
  const attachText = attachList.length
    ? "\n\n## Attached Files & Documents for Assessment\nCarefully read and assess every attached file below. Extract key facts, check consistency & forensic metadata/red flags, highlight gaps or risks, and give clear actionable next steps (including GREEN | AMBER | RED verdict if visa-related).\n" +
      attachList.map((a, idx) => `\n### File ${idx + 1}: ${a.name} (${a.kind ?? "file"}, ${Math.max(1, Math.ceil(a.size / 1024))} KB)\n${(a.text || "").slice(0, 22000)}`).join("\n")
    : "";
  const images = attachList
    .filter((a) => a.kind === "image" && a.previewUrl?.startsWith("data:"))
    .map((a) => {
      const m = a.previewUrl!.match(/^data:([^;]+);base64,(.+)$/);
      return m ? { mimeType: m[1], data: m[2] } : null;
    })
    .filter(Boolean) as { mimeType: string; data: string }[];

  if (opt.routine) s.pushMsg(botId, { id: uid(), role: "note", content: `Routine ran · ${opt.routine}`, time: Date.now() });
  const history = (S().threads[botId] ?? []).filter((m) => m.role !== "note" && (m.content || m.role === "user")).slice(-30);
  s.pushMsg(botId, {
    id: uid(),
    role: "user",
    content: userText,
    time: Date.now(),
    attachments: attachList.map(({ name, size, kind, previewUrl }) => ({ name, size, kind, previewUrl })),
  });
  if (!opt.routine && /\b(remember|don't forget|always reply)\b|মনে রাখ|সবসময়/i.test(userText)) s.addDoc({ title: userText.replace(/\s+/g, " ").slice(0, 56), content: userText, source: "Auto-memory", botId, pinned: true });

  const mid = uid();
  s.pushMsg(botId, { id: mid, role: "assistant", content: "", steps: [], time: Date.now(), model: `${bot0.provider}/${bot0.agentId ? "agent" : bot0.model}` });
  const ctl = new AbortController();
  R().set({ live: { ...R().live, [botId]: mid }, controllers: { ...R().controllers, [botId]: ctl } });
  s.updateBot(botId, { status: "working", preview: opt.routine ? `Running routine: ${opt.routine}` : "Working…", updatedAt: Date.now() });

  const patch = (fn: (m: any) => any) => S().patchMsg(botId, mid, fn);
  const addStep = (st: Step) => patch((m) => ({ ...m, steps: [...(m.steps ?? []), st] }));
  const setStep = (id: string, p: Partial<Step>) => patch((m) => ({ ...m, steps: (m.steps ?? []).map((x: Step) => (x.id === id ? { ...x, ...p } : x)) }));

  const bot = S().bots.find((b) => b.id === botId)!;
  const msgs: ChatMsg[] = [
    { role: "system", content: buildSystem(bot, userText) },
    ...history.map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: visibleText(m.content) || "(no content)" }) as ChatMsg),
    { role: "user", content: userText + attachText },
  ];

  const startedAt = Date.now();
  s.recordEvent({ botId, botName: bot.name, kind: "start", label: userText.slice(0, 60) });

  // Auto-open live browser on demand when user asks to open/browse a portal (handles English, Bangla, Banglish & common typos)
  if (!opt.routine && bot.tools.includes("browse")) {
    const urlHit = userText.match(/https?:\/\/[^\s)>"']+/i)?.[0];
    const domainHit = !urlHit
      ? userText.match(/\b([a-z0-9-]+\.(?:gov\.au|gov\.rs|gov\.tr|gov\.sg|gov\.my|gov\.sa|gov\.bh|gov\.uk|kdmid\.ru|gov|com|org|net|io|ai|ca|eu))\b/i)?.[1]
      : null;
    const isWorkIntent = /\b(work|job|employ|employer|sponsor|sponsorship|482|186|494|skilled|permit|ep|s\s*pass|esd|qiwa|lmra)\b|ওয়ার্ক|কাজ|স্পন্সর|চাকরি/i.test(
      userText,
    );
    const countryPortal =
      /austra|austrila|aussie|immi\.homeaffairs|অস্ট্রেল/i.test(userText)
        ? isWorkIntent
          ? "https://immi.homeaffairs.gov.au/visas/working-in-australia"
          : "https://immi.homeaffairs.gov.au"
        : /serb|serbya|mfa\.gov\.rs|সার্বি/i.test(userText)
          ? isWorkIntent
            ? "https://mfa.gov.rs/en/citizens/travel-serbia/visa-requirements"
            : "https://mfa.gov.rs"
          : /russi|rusia|kdmid|রাশি/i.test(userText)
            ? "https://evisa.kdmid.ru"
            : /turk|turky|türkiy|তুরস্ক/i.test(userText)
              ? "https://www.evisa.gov.tr/en/"
              : /singap|singapur|mom\.gov\.sg|সিঙ্গাপ/i.test(userText)
                ? isWorkIntent
                  ? "https://www.mom.gov.sg/passes-and-permits"
                  : "https://mom.gov.sg"
                : /malays|malyasia|malysia|esd\.imi|মালয়েশ/i.test(userText)
                  ? "https://esd.imi.gov.my"
                  : /saudi|soudi|ksa|mofa\.gov\.sa|সৌদি/i.test(userText)
                    ? "https://visa.mofa.gov.sa"
                    : /bahra|bahar|evisa\.gov\.bh|বাহরাই/i.test(userText)
                      ? "https://www.evisa.gov.bh"
                      : null;
    const countryId =
      /austra|austrila|aussie|অস্ট্রেল/i.test(userText)
        ? "au"
        : /serb|serbya|সার্বি/i.test(userText)
          ? "rs"
          : /russi|rusia|রাশি/i.test(userText)
            ? "ru"
            : /turk|turky|তুরস্ক/i.test(userText)
              ? "tr"
              : /singap|singapur|সিঙ্গাপ/i.test(userText)
                ? "sg"
                : /malays|malyasia|malysia|মালয়েশ/i.test(userText)
                  ? "my"
                  : /saudi|soudi|ksa|সৌদি/i.test(userText)
                    ? "sa"
                    : /bahra|bahar|বাহরাই/i.test(userText)
                      ? "bh"
                      : null;
    const wantsBrowse =
      !!urlHit ||
      !!domainHit ||
      /\b(open|browse|visit|portal|website|apply online|check visa|visa status|live browser|check site|browser|borwser|browsr|khoro|khulo|kholo|dekhao|dekhi|show site)\b|ব্রাউজার|পোর্টাল|ওয়েবসাইট|খুলো|খোলো|দেখাও|ভিসা চেক|ভিসা অ্যাপ্লাই|আবেদন লিংক/i.test(
        userText,
      );
    if (wantsBrowse) {
      if (countryId) {
        S().setSettings((st) => ({ ...st, activeBrowserProfileId: countryId }));
      }
      const targetUrl = urlHit || (domainHit ? normUrl(domainHit) : null) || countryPortal;
      const previewSid = uid();
      addStep({
        id: previewSid,
        tool: "browse",
        label: targetUrl
          ? `Live preview · ${targetUrl.replace(/^https?:\/\//, "").split("/")[0]}`
          : "Live Google search preview",
        status: "running",
      });
      (targetUrl ? browse(bot, targetUrl) : search(bot, userText.slice(0, 90)))
        .then((res) => {
          setStep(previewSid, {
            status: "done",
            screenshot: res.screenshot,
            url: res.url,
            detail: ("title" in res ? res.title : undefined) || "Tap to zoom full screen",
          });
        })
        .catch(() => {
          setStep(previewSid, { status: "error", detail: "Could not load preview" });
        });
    }
  }

  let finalText = "";
  try {
    const maxSteps = Math.max(1, S().settings.maxSteps);
    for (let step = 0; step < maxSteps + 1; step++) {
      let rawBuf = "";
      let shownLen = 0;
      let reasoning = "";
      let rafId: number | null = null;
      let streamDone = false;
      let lastTick = 0;

      // Ultra-fast 60fps word/grapheme typewriter pacing so replies glide rapidly and smoothly
      const drainFrame = (now: number) => {
        rafId = null;
        if (ctl.signal.aborted) return;
        const gap = rawBuf.length - shownLen;
        if (gap <= 0) {
          if (!streamDone) rafId = window.requestAnimationFrame(drainFrame);
          return;
        }
        if (now - lastTick >= 13 || streamDone) {
          lastTick = now;
          const stepChars =
            streamDone && gap > 140
              ? Math.ceil(gap / 3)
              : gap > 220
                ? Math.ceil(gap / 4)
                : gap > 88
                  ? 16
                  : gap > 32
                    ? 8
                    : 4;
          let nextIdx = Math.min(rawBuf.length, shownLen + stepChars);
          // Snap cleanly forward to the next word/space boundary so each word fades in individually
          if (nextIdx < rawBuf.length) {
            const ws = rawBuf.slice(nextIdx, nextIdx + 14).search(/[\s\n.,;:!?—|]/);
            if (ws > 0) nextIdx += ws + 1;
          }
          // Avoid splitting UTF-16 surrogate pairs (emojis / astral chars)
          if (nextIdx < rawBuf.length) {
            const code = rawBuf.charCodeAt(nextIdx - 1);
            if (code >= 0xd800 && code <= 0xdbff) nextIdx++;
          }
          shownLen = Math.min(rawBuf.length, nextIdx);
          const slice = rawBuf.slice(0, shownLen);
          patch((m) => ({
            ...m,
            content: slice,
            reasoning: reasoning || m.reasoning,
          }));
        }
        if (shownLen < rawBuf.length || !streamDone) {
          rafId = window.requestAnimationFrame(drainFrame);
        }
      };
      const kickRaf = () => {
        if (!rafId && !ctl.signal.aborted) {
          rafId = window.requestAnimationFrame(drainFrame);
        }
      };

      const out = await streamChat({
        provider: bot.provider, model: bot.model, botId,
        messages: msgs, temperature: S().settings.temperature, signal: ctl.signal,
        images: step === 0 ? images : undefined,
        onToken: (t) => { rawBuf += t; kickRaf(); },
        onReasoning: (t) => { reasoning += t; },
      });
      streamDone = true;
      rawBuf = out;
      // Wait briefly for remaining smooth reveal if it's short, capped so we never stall
      const drainWaitStart = Date.now();
      while (
        !ctl.signal.aborted &&
        shownLen < rawBuf.length &&
        rawBuf.length - shownLen < 280 &&
        Date.now() - drainWaitStart < 420 &&
        !parseTool(out)
      ) {
        kickRaf();
        await new Promise((r) => window.setTimeout(r, 24));
      }
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      const call = step < maxSteps ? parseTool(out) : null;
      if (!call || !bot.tools.includes(call.name)) {
        const parsedSugs = parseSuggestions(out);
        finalText = visibleText(out).trim() || out.trim();
        const curLang = S().settings.language;
        const hasBanglaSugs =
          curLang === "en" ||
          (parsedSugs.length >= 2 && parsedSugs.every((x) => /[\u0980-\u09FF]/.test(x)));
        const suggestions =
          parsedSugs.length >= 2 && hasBanglaSugs
            ? parsedSugs
            : buildSmartSuggestions(userText, finalText, curLang);
        patch((m) => ({
          ...m,
          content: finalText,
          suggestions,
          reasoning: reasoning || m.reasoning,
        }));
        break;
      }

      // Tool call
      patch((m) => ({ ...m, content: "" }));
      msgs.push({ role: "assistant", content: out });
      const sid = uid();
      const a = call.args;
      const label = ({
        search: `Searched “${a.query}”`, browse: `Opened ${String(a.url ?? "").replace(/^https?:\/\//, "").slice(0, 60)}`, click: `Clicked “${a.text}”`, type: `Typed into ${a.selector}`,
        pdf: `Generated PDF · ${a.title}`, whatsapp: "Sent to WhatsApp", remember: `Saved to Brain · ${a.title}`, ask_bot: `Ran sub-task`,
      } as Record<string, string>)[call.name] ?? `${TOOL_INFO[call.name]?.label ?? call.name}`;
      addStep({ id: sid, tool: call.name, label, note: call.before || undefined, status: "running" });
      let result = "";
      try {
        if ((call.name === "click" || call.name === "type") && S().settings.approvals) {
          setStep(sid, { status: "approval", detail: call.name === "type" ? `“${a.text}”` : undefined });
          s.updateBot(botId, { status: "waiting", preview: `Needs approval: ${label}` });
          const ok = await requestApproval(sid);
          s.updateBot(botId, { status: "working", preview: "Working…" });
          if (!ok) { setStep(sid, { status: "denied" }); msgs.push({ role: "user", content: `TOOL_RESULT ${call.name}: The user DENIED this action. Do not retry it; continue or explain.` }); continue; }
          setStep(sid, { status: "running" });
        }
        switch (call.name) {
          case "search": { const r = await search(bot, String(a.query ?? userText)); result = r.text; setStep(sid, { status: "done", screenshot: r.screenshot, url: r.url, detail: "Results read" }); break; }
          case "browse": { const r = await browse(bot, String(a.url)); result = r.text; setStep(sid, { status: "done", screenshot: r.screenshot, url: r.url, detail: r.title }); break; }
          case "click": case "type": {
            const payload =
              call.name === "click"
                ? { action: "click", text: String(a.text ?? ""), selector: a.selector ? String(a.selector) : undefined }
                : { action: "type", selector: a.selector ? String(a.selector) : undefined, text: String(a.text ?? ""), submit: Boolean(a.submit) };
            const j = await chromiumCall(payload);
            liveBrowser(bot, j.url, "Chromium · live", false, j.screenshot, j.title);
            result = `URL: ${j.url}\nTitle: ${j.title}\n\n${String(j.text || "").slice(0, 6000)}`;
            setStep(sid, { status: "done", screenshot: j.screenshot, url: j.url, detail: j.title });
            break;
          }
          case "table": {
            const st0 = S().settings; const tables = st0.tables ?? [];
            const name = String(a.name || "Table"); const hit = tables.find((t) => String(t.name).toLowerCase() === name.toLowerCase());
            const act = String(a.action || "list");
            if (act === "create") {
              const cols = Array.isArray(a.columns) && a.columns.length ? a.columns.map(String) : Object.keys((a.rows?.[0] as any) ?? {});
              const next = hit ? tables.map((t) => (t === hit ? { ...t, columns: cols } : t)) : [...tables, { id: uid(), name, columns: cols, rows: [] }];
              S().setSettings((st) => ({ ...st, tables: next }));
              result = `Table “${name}” ready with columns: ${cols.join(", ")}`;
            } else if (act === "insert") {
              const rows = Array.isArray(a.rows) ? a.rows : [];
              if (!rows.length) throw new Error("Give at least one row object");
              const cols = hit?.columns?.length ? hit.columns : Object.keys(rows[0]);
              const next = hit ? tables.map((t) => (t === hit ? { ...t, rows: [...t.rows, ...rows] } : t)) : [...tables, { id: uid(), name, columns: cols, rows }];
              S().setSettings((st) => ({ ...st, tables: next }));
              result = `Added ${rows.length} row(s) to “${name}” (${(hit?.rows?.length ?? 0) + rows.length} total).`;
            } else {
              const t = hit; if (!t) throw new Error(`No table named “${name}”. Use action "list" to see tables.`);
              let rows = t.rows ?? [];
              if (a.where && typeof a.where === "object") rows = rows.filter((r) => Object.entries(a.where).every(([k, v]) => String(r[k]) === String(v)));
              if (a.limit) rows = rows.slice(0, Number(a.limit));
              const cols = t.columns?.length ? t.columns : Object.keys(rows[0] ?? {});
              const head = "Table " + t.name + " · " + rows.length + " row(s)";
              const mdRows = rows.map((r) => "| " + cols.map((c) => String(r[c] ?? "")).join(" | ") + " |").join("\n");
              result = head + "\n\n| " + cols.join(" | ") + " |\n| " + cols.map(() => "---").join(" | ") + " |\n" + mdRows;
            }
            setStep(sid, { status: "done", detail: `${act} · ${name}` }); break;
          }
          case "document": {
            const act = String(a.action || "create"); const title = String(a.title || "Untitled");
            const docBody = String(a.content ?? "");
            const docs = S().docs; const hit = docs.find((d) => d.title.toLowerCase() === title.toLowerCase());
            if (act === "create" || act === "update") {
              if (hit) { S().updateDoc(hit.id, { content: docBody, source: String(a.scope || hit.source || "global") }); result = `Updated document “${title}”.`; }
              else { S().addDoc({ title, content: docBody, source: String(a.scope || "global") }); result = `Created document “${title}”.`; }
              S().setSettings((st) => ({
                ...st,
                artifacts: [
                  { id: uid(), title, content: docBody, kind: "markdown", createdAt: Date.now() },
                  ...(st.artifacts ?? []),
                ].slice(0, 40),
              }));
            } else if (act === "read") { if (!hit) throw new Error(`No document “${title}”`); result = `# ${hit.title}

${hit.content}`; }
            else result = `Documents: ${docs.map((d) => `${d.title} (${d.source})`).join(", ") || "none yet"}`;
            setStep(sid, { status: "done", detail: `${act} · ${title}`, markdown: act === "read" ? hit?.content : docBody }); break;
          }
          case "webpage": case "slides": case "hyperapp": {
            const title = String(a.title || "Untitled");
            const artBody = String(a.markdown || a.html || "");
            const html = call.name === "webpage" ? buildWebpage({ title, html: a.html, markdown: a.markdown })
              : call.name === "slides" ? buildSlides({ title, slides: Array.isArray(a.slides) ? a.slides : [{ title, body: a.markdown || "" }] })
              : buildHyperapp({ title, html: a.html, markdown: a.markdown });
            const opened = openHtml(html, title);
            S().setSettings((st) => ({ ...st, artifacts: [{ id: uid(), title, content: artBody, kind: call.name, createdAt: Date.now() }, ...(st.artifacts ?? [])].slice(0, 40) }));
            result = `${call.name} “${title}” is open in a new tab.`;
            setStep(sid, { status: "done", detail: title, link: opened.url, linkLabel: "Open", markdown: artBody }); break;
          }
          case "image": {
            const promptText = String(a.prompt || userText || "").trim();
            if (!promptText) throw new Error("Provide a visual prompt to generate an image.");
            const ir = await fetch("/api/image", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ prompt: promptText }),
              signal: ctl.signal,
            });
            const ij = await ir.json().catch(() => ({}));
            if (!ir.ok || !ij.ok || !ij.url) {
              throw new Error(ij.error || "Image generation failed — please retry.");
            }
            const fname = `visahobe-image-${Date.now()}.png`;
            result = `Generated image successfully for: "${promptText}". Preview and download link are already shown to the user.`;
            setStep(sid, {
              status: "done",
              detail: fname,
              screenshot: ij.url,
              link: ij.url,
              linkLabel: "Download Image",
            });
            break;
          }
          case "tts":
          case "transcribe": {
            throw new Error(`The ${call.name} tool is not enabled on this server yet.`);
          }
          case "pdf": {
            const pdfTitle = String(a.title || "VisaHOBe Report");
            const pdfBody = String(a.markdown || finalText || "");
            const r = makePdf(pdfTitle, pdfBody);
            S().setSettings((st) => ({
              ...st,
              artifacts: [
                { id: uid(), title: pdfTitle, content: pdfBody, kind: "markdown", createdAt: Date.now() },
                ...(st.artifacts ?? []),
              ].slice(0, 40),
            }));
            result = `PDF "${r.filename}" prepared (${Math.max(1, Math.ceil(pdfBody.length / 2600))} pages) with an interactive inline preview card shown to the user.`;
            setStep(sid, {
              status: "done",
              detail: pdfTitle,
              link: r.url,
              linkLabel: "Download PDF",
              markdown: pdfBody,
            });
            break;
          }
          case "whatsapp": {
            const w = S().settings.whatsapp; const text = String(a.text ?? ""); const phone = String(a.phone || w.phone || "").replace(/\D/g, "");
            if (w.token && w.phoneNumberId && phone) {
              if (S().settings.approvals) {
                setStep(sid, { status: "approval", detail: `To +${phone}: ${text.slice(0, 80)}…` });
                s.updateBot(botId, { status: "waiting", preview: "Needs approval: WhatsApp message" });
                const ok = await requestApproval(sid);
                s.updateBot(botId, { status: "working" });
                if (!ok) { setStep(sid, { status: "denied" }); msgs.push({ role: "user", content: "TOOL_RESULT whatsapp: user denied sending." }); continue; }
              }
              const r = await fetch(`https://graph.facebook.com/v21.0/${w.phoneNumberId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${w.token}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "text", text: { body: text.slice(0, 4000) } }) });
              const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message || "WhatsApp API error");
              result = "Message sent via WhatsApp Cloud API."; setStep(sid, { status: "done", detail: `+${phone}` });
            } else if (S().settings.connectors?.telegram?.token || S().settings.connectors?.slack?.webhook) {
              const via = await sendAny(S().settings, text, phone || undefined);
              result = `${via}.`; setStep(sid, { status: "done", detail: via });
            } else {
              const link = `https://wa.me/${phone}?text=${encodeURIComponent(text.slice(0, 3500))}`;
              result = "A one-tap WhatsApp link was prepared for the user to send."; setStep(sid, { status: "done", detail: phone ? `+${phone}` : "Choose contact", link, linkLabel: "Open WhatsApp" });
            }
            break;
          }
          case "google": {
            const g = S().settings.connectors?.google ?? {};
            const liveToken = getGoogleToken() || (googleAlive(g) ? g.token : null);
            if (!liveToken) throw new Error("Google Drive & Gmail is not connected yet — open Visa → Drive/Mail or Profile → Workspace and click Sign in with Google.");
            if (String(a.action).toLowerCase() === "gmail_send") {
              setStep(sid, { status: "approval", detail: `Send email to ${a.to}: “${String(a.subject || "VisaHOBe").slice(0, 70)}”` });
              s.updateBot(botId, { status: "waiting", preview: "Needs approval: send email" });
              const ok = await requestApproval(sid);
              s.updateBot(botId, { status: "working", preview: "Working…" });
              if (!ok) {
                setStep(sid, { status: "denied" });
                msgs.push({ role: "user", content: "TOOL_RESULT google: The user DENIED sending this email." });
                continue;
              }
              setStep(sid, { status: "running" });
            }
            const out = await googleAction(liveToken, a);
            result = out;
            setStep(sid, { status: "done", detail: String(a.action) });
            if (/docs\.google\.com|drive\.google\.com/.test(out)) setStep(sid, { status: "done", detail: String(a.action), link: (out.match(/https:\/\/[^\s]+/) ?? [""])[0], linkLabel: "Open in Google" });
            break;
          }
          case "remember": { S().addDoc({ title: String(a.title || "Memory"), content: String(a.content || ""), source: bot.name, botId }); result = "Saved to Brain."; setStep(sid, { status: "done" }); break; }
          case "ask_bot": {
            const peer = S().bots.find((b) => b.name.toLowerCase() === String(a.bot ?? "").toLowerCase()) ?? S().bots.find((b) => b.name.toLowerCase().includes(String(a.bot ?? "").toLowerCase())) ?? bot;
            const ans = await streamChat({
              provider: peer.provider,
              model: peer.model,
              signal: ctl.signal,
              messages: [{ role: "system", content: peer.system + "\n\n" + (KNOWLEDGE[peer.knowledge ?? ""] ?? "") + `\nFocus on this sub-task and answer thoroughly.` }, { role: "user", content: String(a.message) }],
            });
            result = ans;
            setStep(sid, { status: "done", detail: `${peer.name} completed sub-task` });
            break;
          }
        }
      } catch (e: any) {
        if (ctl.signal.aborted) throw e;
        result = `ERROR: ${e?.message ?? e}`;
        setStep(sid, { status: "error", detail: String(e?.message ?? e).slice(0, 120) });
      }
      msgs.push({ role: "user", content: `TOOL_RESULT ${call.name}:\n${result.slice(0, 9000)}` });
    }
    // On-demand fallback: if user explicitly requested PDF / DOC / Artifact and the model wrote the full content without calling a tool, attach the real inline card automatically.
    const cleanFinal = visibleText(finalText).trim();
    if (cleanFinal.length > 100) {
      const msgSteps = S().threads[botId]?.find((m) => m.id === aid)?.steps ?? [];
      const docTitle = (cleanFinal.match(/^#\s+(.+)$/m)?.[1] ?? userText.slice(0, 64)).replace(/[*_`]/g, "").trim() || "VisaHOBe Report";
      const wantsPdf = /\b(generate|create|make|export|build|give|dao|ban[ao]|kor[eo]|ready|download)\b.{0,28}\bpdf\b|\bpdf\s*(file|report|pack|ban[ao]|dao|generate|create|make|export|ready|দেও|দাও|বানাও|তৈরি)/i.test(userText) || /পিডিএফ/i.test(userText);
      const wantsDoc = /\b(word|docx?)\b|\b(doc|document)\s*(file|report|ban[ao]|dao|generate|create|make|ready|বানাও|দাও|তৈরি)/i.test(userText) || /ডক\s*ফাইল|ওয়ার্ড\s*ফাইল/i.test(userText);
      const wantsArtifact = /\b(artifact|artificat|artefact|slides?|presentation|webpage|interactive\s*app)\b/i.test(userText) || /আর্টিফ্যাক্ট/i.test(userText);

      if (wantsPdf && !msgSteps.some((st) => st.tool === "pdf" && st.status === "done")) {
        const r = makePdf(docTitle, cleanFinal);
        S().setSettings((st) => ({
          ...st,
          artifacts: [
            { id: uid(), title: docTitle, content: cleanFinal, kind: "markdown", createdAt: Date.now() },
            ...(st.artifacts ?? []),
          ].slice(0, 40),
        }));
        addStep({
          id: uid(),
          tool: "pdf",
          label: `Generated PDF · ${docTitle}`,
          detail: docTitle,
          status: "done",
          link: r.url,
          linkLabel: "Download PDF",
          markdown: cleanFinal,
        });
      }
      if (wantsDoc && !msgSteps.some((st) => st.tool === "document" && st.status === "done")) {
        S().addDoc({ title: docTitle, content: cleanFinal, source: "global" });
        S().setSettings((st) => ({
          ...st,
          artifacts: [
            { id: uid(), title: docTitle, content: cleanFinal, kind: "markdown", createdAt: Date.now() },
            ...(st.artifacts ?? []),
          ].slice(0, 40),
        }));
        addStep({
          id: uid(),
          tool: "document",
          label: `Generated DOC · ${docTitle}`,
          detail: `create · ${docTitle}`,
          status: "done",
          markdown: cleanFinal,
        });
      }
      if (
        wantsArtifact &&
        !wantsPdf &&
        !wantsDoc &&
        !msgSteps.some((st) => (st.tool === "webpage" || st.tool === "slides" || st.tool === "hyperapp" || st.tool === "document") && st.status === "done")
      ) {
        const html = buildWebpage({ title: docTitle, markdown: cleanFinal });
        const opened = openHtml(html, docTitle);
        S().setSettings((st) => ({
          ...st,
          artifacts: [
            { id: uid(), title: docTitle, content: cleanFinal, kind: "webpage", createdAt: Date.now() },
            ...(st.artifacts ?? []),
          ].slice(0, 40),
        }));
        addStep({
          id: uid(),
          tool: "webpage",
          label: `Generated Artifact · ${docTitle}`,
          detail: docTitle,
          status: "done",
          link: opened.url,
          linkLabel: "Open",
          markdown: cleanFinal,
        });
      }
    }

    const secs = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const verdictMatch = finalText.match(/\b(GREEN|AMBER|RED)\b/);
    s.recordEvent({
      botId,
      botName: bot.name,
      kind: "complete",
      durationMs: Date.now() - startedAt,
      label: userText.slice(0, 60),
      verdict: verdictMatch ? (verdictMatch[1] as "GREEN" | "AMBER" | "RED") : undefined,
    });
    patch((m) => ({ ...m, content: finalText || m.content, time: Date.now(), reasoning: m.reasoning, model: `${m.model} · ${secs}s` }));
    const isActive = useRuntime.getState() && (window as any).__activeBot === botId && !document.hidden;
    S().updateBot(botId, { status: "done", preview: finalText.replace(/[#*`>|]/g, "").replace(/\s+/g, " ").slice(0, 90) || "Done", updatedAt: Date.now(), unread: isActive ? 0 : (S().bots.find((b) => b.id === botId)?.unread ?? 0) + 1 });
    notify(`${bot.name} finished`, finalText);
  } catch (e: any) {
    const aborted = ctl.signal.aborted;
    const err = String(e?.message ?? e);
    if (!aborted) {
      s.recordEvent({ botId, botName: bot.name, kind: "fail", durationMs: Date.now() - startedAt, label: err.slice(0, 80) });
    }
    patch((m) => ({ ...m, error: aborted ? undefined : err, content: m.content || (aborted ? "_Stopped._" : "") }));
    S().updateBot(botId, { status: aborted ? "idle" : "error", preview: aborted ? "Stopped" : err.slice(0, 60), updatedAt: Date.now() });
  } finally {
    const live = { ...R().live }; delete live[botId];
    const ctls = { ...R().controllers }; delete ctls[botId];
    R().set({ live, controllers: ctls });
    const b = R().browser; if (b && b.botId === botId) R().set({ browser: { ...b, loading: false, label: "Session ended" } });
  }
  return finalText;
}

export function stopBot(botId: string) { R().controllers[botId]?.abort(); }

/** Open a URL directly in the live browser (no LLM). */
export async function quickBrowse(url: string, botId?: string) {
  const bot = S().bots.find((b) => b.id === (botId ?? "browser")) ?? S().bots[0];
  R().set({ browserMin: false });
  try { await browse(bot, url); } catch (e: any) { R().showToast(e?.message ?? "Could not open page"); }
  const b = R().browser; if (b) R().set({ browser: { ...b, loading: false, label: "Opened by you" } });
}

export function resolveApproval(stepId: string, ok: boolean) {
  const fn = R().approvals[stepId];
  if (fn) { fn(ok); const a = { ...R().approvals }; delete a[stepId]; R().set({ approvals: a }); }
}

/** Human takeover of the real live Chromium browser session. x/y are 0..1 relative coords. */
export async function takeover(action: "mouse" | "keys" | "scroll" | "back" | "forward" | "reload", args: Record<string, unknown> = {}) {
  const b = R().browser;
  if (b) R().set({ browser: { ...b, loading: true, label: "You're in control" } });
  try {
    let payload: Record<string, unknown>;
    if (action === "mouse") payload = { action: "click", x: args.x, y: args.y };
    else if (action === "keys") payload = { action: "type", text: args.text, submit: Boolean(args.enter) };
    else if (action === "scroll") payload = { action: "scroll", dy: args.dy ?? 500 };
    else payload = { action };
    const j = await chromiumCall(payload);
    const cur = R().browser;
    R().set({
      browser: {
        botId: cur?.botId ?? "nspace",
        botName: cur?.botName ?? "Chromium",
        url: j.url,
        title: j.title,
        screenshot: j.screenshot,
        label: "Chromium · live",
        loading: false,
      },
    });
  } catch (e: any) {
    R().showToast(e?.message ?? "Browser action failed");
    const c = R().browser;
    if (c) R().set({ browser: { ...c, loading: false } });
  }
}
