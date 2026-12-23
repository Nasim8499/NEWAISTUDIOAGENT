// @ts-nocheck
import { useStore, useRuntime, KNOWLEDGE, TOOL_INFO, uid, type Bot, type Step, type ToolName } from "./store";
import { streamChat, type ChatMsg } from "./providers";
import { makePdf, downloadUrl } from "./pdf";
import { exaSearch, connValues } from "./connectors";
import { sendAny } from "./channels";
import { cloudCfg, cloudReady, cloudRun } from "./cloudbrowser";
import { googleAction, googleAlive } from "./google";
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
  const r = await fetch("/api/chromium", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profileId, ...body }),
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
  if (lang === "bn") parts.push(`## LANGUAGE — mandatory, permanent preference
Always write your ENTIRE reply in natural, fluent, native Bangla (বাংলা, Bengali script) exactly as an educated native Bangladeshi speaker writes — warm, clear, never machine-translated. Keep code, URLs, file names, legal/visa codes (e.g. 214(b), V4.2(a), R179(b)), product names and widely used technical terms in their original form. Tool-call JSON stays in English. For documents that must be submitted in English (embassy cover letters, contracts for foreign parties) write the document in English and add a short Bangla explanation; otherwise documents and PDFs are in Bangla.`);
  else if (lang === "en") parts.push("## LANGUAGE\nAlways reply in English.");
  else parts.push("## LANGUAGE\nReply in the same language the user writes in.");
  if (s.settings.adaptive) parts.push(`## ANSWER DEPTH
Match the depth to the question. Short or simple question → short, direct answer (1–4 sentences). Long, detailed, multi-part or expert question → a long, thorough, well-structured answer: headings, numbered steps, examples, tables/checklists, and cover every part of the question. Never pad, never skip important detail.`);
  parts.push(`Current date/time: ${new Date().toString()}. User name: ${s.settings.userName}. Company/workspace: N Space. Format answers in clean Markdown.`);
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

export const visibleText = (t: string) => t.split("<tool>")[0];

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

  // Auto-open live browser on demand when the prompt asks to open/browse a site or check any of the 8 visa portals
  if (!opt.routine && bot.tools.includes("browse")) {
    const urlHit = userText.match(/https?:\/\/[^\s)>"']+/i)?.[0];
    const domainHit = !urlHit
      ? userText.match(/\b([a-z0-9-]+\.(?:gov\.au|gov\.rs|gov\.tr|gov\.sg|gov\.my|gov\.sa|gov\.bh|gov\.uk|kdmid\.ru|gov|com|org|net|io|ai|ca|eu))\b/i)?.[1]
      : null;
    const countryPortal =
      /\b(australia|aussie|immi\.homeaffairs|অস্ট্রেলিয়া)\b/i.test(userText)
        ? "https://immi.homeaffairs.gov.au"
        : /\b(serbia|mfa\.gov\.rs|সার্বিয়া)\b/i.test(userText)
          ? "https://mfa.gov.rs"
          : /\b(russia|russian|kdmid|রাশিয়া)\b/i.test(userText)
            ? "https://evisa.kdmid.ru"
            : /\b(turkey|turkish|türkiye|তুরস্ক)\b/i.test(userText)
              ? "https://evisa.gov.tr"
              : /\b(singapore|mom\.gov\.sg|সিঙ্গাপুর)\b/i.test(userText)
                ? "https://mom.gov.sg"
                : /\b(malaysia|esd\.imi|মালয়েশিয়া)\b/i.test(userText)
                  ? "https://esd.imi.gov.my"
                  : /\b(saudi|ksa|mofa\.gov\.sa|সৌদি)\b/i.test(userText)
                    ? "https://visa.mofa.gov.sa"
                    : /\b(bahrain|evisa\.gov\.bh|বাহরাইন)\b/i.test(userText)
                      ? "https://www.evisa.gov.bh"
                      : null;
    const wantsBrowse =
      !!urlHit ||
      !!domainHit ||
      /\b(open|browse|visit|portal|website|apply online|check visa|visa status|live browser|check site|ব্রাউজার|পোর্টাল|ওয়েবসাইট|খুলো|খোলো|ভিসা চেক|ভিসা অ্যাপ্লাই|আবেদন লিংক)\b/i.test(
        userText,
      );
    if (wantsBrowse) {
      const targetUrl = urlHit || (domainHit ? normUrl(domainHit) : null) || countryPortal;
      R().set({ computerFull: true, rightTab: "computer" });
      if (targetUrl) {
        browse(bot, targetUrl).catch(() => {});
      } else {
        search(bot, userText.slice(0, 90)).catch(() => {});
      }
    }
  }

  let finalText = "";
  try {
    const maxSteps = Math.max(1, S().settings.maxSteps);
    for (let step = 0; step < maxSteps + 1; step++) {
      let buf = "", pending = "", reasoning = "";
      let timer: number | null = null;
      const flush = () => { timer = null; const t = buf; patch((m) => ({ ...m, content: t, reasoning: reasoning || m.reasoning })); };
      const out = await streamChat({
        provider: bot.provider, model: bot.model, botId,
        messages: msgs, temperature: S().settings.temperature, signal: ctl.signal,
        images: step === 0 ? images : undefined,
        onToken: (t) => { buf += t; pending += t; if (!timer) timer = window.setTimeout(flush, 40); },
        onReasoning: (t) => { reasoning += t; if (!timer) timer = window.setTimeout(flush, 60); },
      });
      if (timer) clearTimeout(timer);
      buf = out;
      const call = step < maxSteps ? parseTool(out) : null;
      if (!call || !bot.tools.includes(call.name)) { finalText = visibleText(out).trim() || out.trim(); patch((m) => ({ ...m, content: finalText, reasoning: reasoning || m.reasoning })); break; }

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
            const docs = S().docs; const hit = docs.find((d) => d.title.toLowerCase() === title.toLowerCase());
            if (act === "create" || act === "update") {
              if (hit) { S().updateDoc(hit.id, { content: String(a.content ?? ""), source: String(a.scope || hit.source || "global") }); result = `Updated document “${title}”.`; }
              else { S().addDoc({ title, content: String(a.content ?? ""), source: String(a.scope || "global") }); result = `Created document “${title}”.`; }
            } else if (act === "read") { if (!hit) throw new Error(`No document “${title}”`); result = `# ${hit.title}

${hit.content}`; }
            else result = `Documents: ${docs.map((d) => `${d.title} (${d.source})`).join(", ") || "none yet"}`;
            setStep(sid, { status: "done", detail: `${act} · ${title}` }); break;
          }
          case "webpage": case "slides": case "hyperapp": {
            const title = String(a.title || "Untitled");
            const html = call.name === "webpage" ? buildWebpage({ title, html: a.html, markdown: a.markdown })
              : call.name === "slides" ? buildSlides({ title, slides: Array.isArray(a.slides) ? a.slides : [{ title, body: a.markdown || "" }] })
              : buildHyperapp({ title, html: a.html, markdown: a.markdown });
            const opened = openHtml(html, title);
            S().setSettings((st) => ({ ...st, artifacts: [{ id: uid(), title, kind: call.name, createdAt: Date.now() }, ...(st.artifacts ?? [])].slice(0, 40) }));
            result = `${call.name} “${title}” is open in a new tab.`;
            setStep(sid, { status: "done", detail: title, link: opened.url, linkLabel: "Open" }); break;
          }
          case "tts":
          case "transcribe":
          case "image": {
            throw new Error(`The ${call.name} tool is not enabled on this server yet.`);
          }
          case "pdf": {
            const r = makePdf(String(a.title || "Document"), String(a.markdown || finalText || ""));
            downloadUrl(r.url, r.filename);
            result = `PDF "${r.filename}" generated (${Math.round(r.blob.size / 1024)} KB) and downloaded for the user.`;
            setStep(sid, { status: "done", detail: r.filename, link: r.url, linkLabel: "Download PDF" }); break;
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
            if (!googleAlive(g)) throw new Error("Google Workspace is not connected — open Workspace in the sidebar and tap Connect.");
            const out = await googleAction(g.token, a);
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
