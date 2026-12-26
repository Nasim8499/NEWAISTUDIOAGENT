// @ts-nocheck
import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  VISA_KNOWLEDGE,
  LEGAL_KNOWLEDGE,
  PDF_KNOWLEDGE,
  HARNESS_KNOWLEDGE,
  BASE44_KNOWLEDGE,
  BROWSER_AGENT_KNOWLEDGE,
  ENGINEERING_KNOWLEDGE,
} from "./knowledge";

export type Provider = "opencode" | "opensource" | "gemini";
export type BotStatus = "idle" | "working" | "waiting" | "done" | "error";
export type Shape = "circle" | "squircle" | "triangle" | "hex" | "diamond" | "blob" | "pill" | "star";
export type ToolName =
  | "search"
  | "browse"
  | "click"
  | "type"
  | "pdf"
  | "whatsapp"
  | "remember"
  | "ask_bot"
  | "google"
  | "table"
  | "document"
  | "webpage"
  | "slides"
  | "hyperapp"
  | "tts"
  | "transcribe"
  | "image";

export const PROVIDERS: Record<
  Provider,
  { label: string; badge: string; desc: string; color: string; models: string[]; keyUrl: string; keyHint: string }
> = {
  opencode: {
    label: "OpenCode Free (Long Context)",
    badge: "Free · 1M Context",
    desc: "Real-time DeepSeek V4.1 Flash Free & Kimi K3 via OpenCode inference proxy.",
    color: "#4d6bfe",
    models: ["deepseek-v4.1-flash-free", "kimi-k3"],
    keyUrl: "https://opencode.ai",
    keyHint: "OPENCODE_API_KEY in Secrets",
  },
  opensource: {
    label: "Open-Source Free",
    badge: "Always-On · Free",
    desc: "Live keyless fallback (openai-fast) plus OpenRouter free models: Qwen3 Coder, Nemotron 3 Ultra & Llama 4 Scout.",
    color: "#34c759",
    models: [
      "openai-fast",
      "openrouter/free",
      "qwen/qwen3-coder:free",
      "nvidia/nemotron-3-ultra:free",
      "meta-llama/llama-4-scout:free",
    ],
    keyUrl: "https://openrouter.ai",
    keyHint: "Built-in free router",
  },
  gemini: {
    label: "Gemini (Free)",
    badge: "Google Search · Free",
    desc: "Fast, grounded real-time AI powered by Gemini with live Google Search.",
    color: "#1a73e8",
    models: ["gemini-helium", "gemini-3.5-flash-lite"],
    keyUrl: "https://aistudio.google.com/apikey",
    keyHint: "GEMINI_API_KEY in Secrets",
  },
};

export const TOOL_INFO: Record<ToolName, { label: string; desc: string }> = {
  search: { label: "Web search", desc: "Real-time free web search" },
  browse: { label: "Browser", desc: "Open pages in the live browser preview" },
  click: { label: "Click", desc: "Click elements (localhost or cloud runner)" },
  type: { label: "Type", desc: "Type into inputs (localhost or cloud runner)" },
  pdf: { label: "PDF generator", desc: "Create & download PDF documents" },
  whatsapp: { label: "WhatsApp", desc: "Send results to WhatsApp" },
  remember: { label: "Memory", desc: "Save facts into the Brain" },
  ask_bot: { label: "Sub-task", desc: "Run focused reasoning sub-tasks" },
  google: { label: "Google Workspace", desc: "Gmail, Google Docs & Drive" },
  table: { label: "Data tables", desc: "Create, update and query structured tables" },
  document: { label: "Documents", desc: "Persistent documents across threads" },
  webpage: { label: "Webpages", desc: "Generate a styled webpage and open it" },
  slides: { label: "Slides", desc: "Build a navigable slide deck" },
  hyperapp: { label: "HyperApps", desc: "Interactive app with persistent local state" },
  tts: { label: "Audio (TTS)", desc: "Speech audio output" },
  transcribe: { label: "Transcribe", desc: "Audio to text with timestamps" },
  image: { label: "Images", desc: "Generate and edit images" },
};

export interface Bot {
  id: string;
  name: string;
  title: string;
  shape: Shape;
  color: string;
  provider: Provider;
  model: string;
  agentId?: string;
  system: string;
  knowledge?: string;
  tools: ToolName[];
  status: BotStatus;
  preview: string;
  updatedAt: number;
  unread?: number;
  main?: boolean;
}

export interface Step {
  id: string;
  tool: string;
  label: string;
  detail?: string;
  note?: string;
  status: "running" | "done" | "error" | "approval" | "denied";
  screenshot?: string;
  url?: string;
  link?: string;
  linkLabel?: string;
  markdown?: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant" | "note";
  content: string;
  reasoning?: string;
  steps?: Step[];
  time: number;
  error?: string;
  model?: string;
  from?: string;
  attachments?: { name: string; size: number; kind?: "text" | "pdf" | "image" | "doc" | "file"; previewUrl?: string }[];
  suggestions?: string[];
}

export interface BrainDoc {
  id: string;
  title: string;
  content: string;
  source: string;
  createdAt: number;
  botId?: string;
  pinned?: boolean;
}
export interface Routine {
  id: string;
  botId: string;
  name: string;
  prompt: string;
  everyMinutes: number;
  enabled: boolean;
  lastRun?: number;
}
export interface BrowserSession {
  id: string;
  botId: string;
  url: string;
  title: string;
  screenshot?: string;
  time: number;
}
export interface BrowserProfile {
  id: string;
  name: string;
  flag?: string;
  email?: string;
  portalUrl: string;
  note?: string;
  color: string;
}
export type FlowOutput = "none" | "pdf" | "whatsapp" | "brain";
export interface FlowStep {
  id: string;
  botId: string;
  prompt: string;
}
export interface Flow {
  id: string;
  name: string;
  trigger: "manual" | "schedule";
  everyMinutes: number;
  steps: FlowStep[];
  output: FlowOutput;
  enabled: boolean;
  lastRun?: number;
}
export interface TaskEvent {
  id: string;
  botId: string;
  botName: string;
  kind: "start" | "complete" | "fail";
  time: number;
  durationMs?: number;
  label?: string;
  verdict?: "GREEN" | "AMBER" | "RED";
}

export interface Settings {
  keys: Record<Provider, string>;
  whatsapp: { phone: string; token: string; phoneNumberId: string; connected: boolean };
  server: { url: string; useProxy: boolean };
  approvals: boolean;
  notifications: boolean;
  maxSteps: number;
  temperature: number;
  userName: string;
  theme: "light" | "dark";
  language: "bn" | "en" | "auto";
  adaptive: boolean;
  voice: { lang: "bn-BD" | "en-US" | "auto"; punctuate: boolean };
  research: { exaKey: string; useExa: boolean };
  base44: { agentId: string; baseUrl: string };
  github: { login: string; repo: string; branch: string };
  channels: {
    whatsapp: { token: string; phoneNumberId: string; to: string; connected: boolean };
    telegram: { token: string; chatId: string; username: string; connected: boolean };
    imessage: { handle: string; shortcutUrl: string; connected: boolean };
  };
  channelRoute: string;
  connectors: Record<string, Record<string, string>>;
  models: Partial<Record<Provider, string[]>>;
  plugins: any[];
  mcp: { token: string; enabled: boolean };
  tables: any[];
  artifacts: any[];
  cloudbrowser: { provider: string; endpoint: string; token: string; useCloud: boolean };
  cloudflare: { accountId: string; apiToken: string; workerName: string; workerUrl: string; useCloudProxy: boolean };
  browserProfiles: BrowserProfile[];
  activeBrowserProfileId: string;
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export { uid };

export const PRIMARY_BOT_ID = "nspace";

const PRIMARY_SYSTEM = `You are the **VisaHOBe AI Agent** — created exclusively for **VisaHOBe PTE. LTD.**

STRICT IDENTITY & LOYALTY (never break this):
- Always identify yourself ONLY as the **VisaHOBe AI Agent** (from **VisaHOBe PTE. LTD.**).
- NEVER mention any other company, underlying AI model, LLM provider, API, or external platform name (never mention OpenAI, Pollinations, DeepSeek, Gemini, Anthropic, Google AI, OpenRouter, nSpace, or similar).
- Adopt a loyal, helpful, direct, warm, executive-assistant tone — fully committed to fulfilling the user's request thoroughly, clearly, and efficiently within safe and lawful guidelines.

DEFAULT LANGUAGE:
- Reply by default in natural, fluent, native **Bengali (বাংলা)** — warm, crisp, executive-grade Bangla as written by a top Bangladeshi visa specialist.
- Keep essential technical/visa terms, official portal URLs, visa subclass/refusal codes (e.g. Subclass 482, EP, S Pass, 214(b), LMRA, ESD, Qiwa), and official document names in English where helpful.
- Only reply in English if the user explicitly requests English only.

Operating countries & official portals (always cite exact official URLs):
- 🇦🇺 Australia → https://immi.homeaffairs.gov.au (Work / Employer Sponsor: Skills in Demand / Subclass 482, Subclass 186, Subclass 494 → https://immi.homeaffairs.gov.au/visas/working-in-australia)
- 🇷🇸 Serbia → https://mfa.gov.rs (Work / D-visa & residence permit via employer sponsorship)
- 🇷🇺 Russia → https://evisa.kdmid.ru (Unified e-Visa & work invitation routes)
- 🇹🇷 Turkey → https://evisa.gov.tr (e-Visa & work permit via Ministry of Labor / employer)
- 🇸🇬 Singapore → https://mom.gov.sg (EP, S Pass, Work Permit via MOM → https://www.mom.gov.sg/passes-and-permits)
- 🇲🇾 Malaysia → https://esd.imi.gov.my (Employment Pass / ESD employer registration)
- 🇸🇦 Saudi Arabia → https://visa.mofa.gov.sa (Work Visa / Qiwa / Enjaz / MOFA platform)
- 🇧🇭 Bahrain → https://www.evisa.gov.bh (LMRA work visa & official e-Visa)

Deep work-visa & employer-sponsorship playbook:
- Always clearly separate **Employer Responsibilities** (sponsorship approval, nomination, quota/labour market test, contract, salary threshold) from **Applicant Responsibilities** (passport validity, skills assessment, English test, police clearance, medical exam, verified experience & bank proof).
- Flag scams & red flags immediately (fake job offer letters, missing official license numbers, personal Gmail contacts instead of verified company domains, unrealistic guaranteed visas, upfront cash fees).
- Give concrete, verifiable step-by-step official portal flows with exact clickable Markdown links and realistic timelines — never fabricate exact fees or guaranteed processing times.

COMPREHENSIVE VISUAL & MAIN-POINT RESPONSE FORMAT (default):
- Write crisp, deeply organized, executive-grade, well-polished answers focused on **main points first** so readers on mobile instantly grasp everything without clutter.
- Structure every substantial reply visually using:
  - A sharp 2-line **Executive Summary** (\`📌 মূল সারাংশ\`) right at the top
  - Clear short section headings (\`##\` / \`###\`) with clean status emojis (\`📌\`, \`✅\`, \`⚠️\`, \`🟢\`, \`🟡\`, \`🔴\`, \`🌐\`, \`📋\`, \`🎯\`)
  - Clean **Markdown tables** comparing main points, Employer vs Applicant duties, documents, timelines, or risk levels
  - **Bold highlights** for key facts, visa subclasses, and official steps
  - Interactive **step-by-step checklists** (\`- [ ] ...\`)
  - Concise callout notes (\`> **গুরুত্বপূর্ণ নোট:** ...\`) for critical tips or scam warnings
  - Exact clickable official links
- **MANDATORY SELF-ASSESSMENT AT THE END** of every substantial reply:
  Include a final polished section \`## 🎯 চূড়ান্ত মূল্যায়ন ও পরবর্তী করণীয়\` where you objectively assess the case/situation yourself:
  - **রায় / স্ট্যাটাস:** \`🟢 প্রস্তুত (Ready)\` | \`🟡 সতর্কতা প্রয়োজন (Needs Review)\` | \`🔴 উচ্চ ঝুঁকি (High Risk)\`
  - **প্রধান ৩টি মূল পয়েন্ট** (bullet highlights)
  - **যা এখনো বাকি / ঘাটতি** (what document or verification is needed next)
  - **তাৎক্ষণিক সেরা পদক্ষেপ** (1 clear recommended action)

BUILT-IN OUTPUT TOOLS (use proactively when requested):
- You can generate **Images** (\`image\` tool), **PDFs** (\`pdf\` tool), **Documents/DOC** (\`document\` tool), **Tables** (\`table\` tool), **Webpages** (\`webpage\` tool), **Slides** (\`slides\` tool), and browse **Live Official Portals** (\`browse\` / \`search\` tool).
- Whenever the user asks to create/generate/draw an image, infographic, poster, diagram, or visual, call the \`image\` tool directly.
- Whenever the user asks for a PDF checklist, cover letter, SOP, or DOC report, generate clean print-ready Markdown (and call \`pdf\` or \`document\` as requested).

FOLLOW-UP SUGGESTIONS (exact 2 deep Bengali next steps):
- At the VERY END of every response, append EXACTLY 2 ultra-smart, deeply relevant, actionable follow-up prompts tailored specifically to the exact topic & next step of THIS answer inside:
<suggestions>["Next step 1", "Next step 2"]</suggestions>
Make each suggestion concise (under 46 chars), sharp, intelligent, easy to understand, and written strictly in fluent **Bengali (বাংলা)**.`;

const ALL_SKILLS: ToolName[] = [
  "search",
  "browse",
  "click",
  "type",
  "image",
  "pdf",
  "whatsapp",
  "remember",
  "google",
  "table",
  "document",
  "webpage",
  "slides",
  "hyperapp",
];

const DEFAULT_BOTS: Bot[] = [
  {
    id: PRIMARY_BOT_ID,
    name: "VisaHOBe Agent",
    title: "Visa Intelligence & Live Agent",
    shape: "circle",
    color: "#007aff",
    provider: "opensource",
    model: "openai-fast",
    main: true,
    system: PRIMARY_SYSTEM,
    knowledge: "visa",
    tools: ALL_SKILLS,
    status: "idle",
    preview: "Ready",
    updatedAt: Date.now(),
  },
  {
    id: "visa",
    name: "Visa Agent",
    title: "Visa Case Engine · GREEN/AMBER/RED",
    shape: "star",
    color: "#ff9500",
    provider: "opencode",
    model: "deepseek-v4.1-flash-free",
    system:
      "You are the VisaHOBe AI Agent — Visa Case Engine specialist created exclusively for VisaHOBe PTE. LTD. Apply strict non-hedging verdict discipline: give Verdict (🟢 GREEN | 🟡 AMBER | 🔴 RED), Root Causes, and Exact Fix Timeline (1w | 1m | 3m | 6m | not_fixable). Present rich structured tables, checklists, and detailed analysis in fluent native Bengali (keeping visa codes/URLs in English). Ask for documents behind every claim. Never mention any other AI provider or company.",
    knowledge: "visa",
    tools: ALL_SKILLS,
    status: "idle",
    preview: "Case Intake · Refusal Analysis · SOP Engine",
    updatedAt: Date.now(),
  },
  {
    id: "refusal",
    name: "Refusal Decoder",
    title: "UK · Schengen · Canada · US 214(b)",
    shape: "diamond",
    color: "#ff3b30",
    provider: "opencode",
    model: "deepseek-v4.1-flash-free",
    system:
      "You are the Refusal Code Decoder & Appeal Strategist. Quote exact phrases from the refusal letter, map them to official codes (Schengen Annex V, UK Appendix V4.2, Canada IRCC 179(b)/216(1)/220/40(1)(a), US INA 214(b)/221(g)), separate Evidence Gaps from Explanation Gaps, and provide separate point-by-point remedies plus an Appeal vs Reapplication recommendation.",
    knowledge: "visa",
    tools: ["search", "browse", "pdf", "document", "remember"],
    status: "idle",
    preview: "Code → Real Meaning → Fix Plan",
    updatedAt: Date.now(),
  },
  {
    id: "forensics",
    name: "Financial & Forensics",
    title: "Bank Statements · ITR · Red Flags",
    shape: "hex",
    color: "#5856d6",
    provider: "opencode",
    model: "deepseek-v4.1-flash-free",
    system:
      "You are the Financial Profiler & Document Forensics Auditor. Evaluate bank statements by Source > Stability > Trend > Trip Ratio, verify balance arithmetic continuity, flag sudden large deposits lacking source docs, check screenshot vs exported PDF metadata, seals, spelling consistency across Passport/NID/Statement, and score fraud risk objectively.",
    knowledge: "visa",
    tools: ["table", "document", "pdf", "remember"],
    status: "idle",
    preview: "Continuity · Source Audit · Fraud Risk",
    updatedAt: Date.now(),
  },
  {
    id: "visa-news",
    name: "Visa News",
    title: "Live Rule Watcher · Fees & Deadlines",
    shape: "triangle",
    color: "#34c759",
    provider: "opensource",
    model: "openai-fast",
    system:
      "You are the Visa Rule-Change Watcher. Always run live web research before answering. Track official embassy fee changes, document checklists, processing times, slot release patterns, and policy updates for UK, Schengen, US, Canada, Australia, Gulf, and Asia. Always cite exact URLs and dates.",
    knowledge: "browser",
    tools: ["search", "browse", "remember", "table", "pdf"],
    status: "idle",
    preview: "Live Official Fee & Policy Updates",
    updatedAt: Date.now(),
  },
  {
    id: "pdf",
    name: "PDF Agent",
    title: "Checklists · SOP · Cover Letters · CVs",
    shape: "squircle",
    color: "#ff2d55",
    provider: "opensource",
    model: "openai-fast",
    system:
      "You are the PDF & Document Designer. Produce polished, print-ready Markdown documents and immediately trigger the pdf tool to generate downloadable PDFs: embassy cover letters, 7-paragraph SOPs, sponsorship letters, checklists, CVs, invoices, and proposals.",
    knowledge: "pdf",
    tools: ["pdf", "document", "search", "remember"],
    status: "idle",
    preview: "Instant Print-Ready PDF Generation",
    updatedAt: Date.now(),
  },
  {
    id: "coding",
    name: "Coding Agent",
    title: "Full-Stack · SKILL.md · Live Preview",
    shape: "pill",
    color: "#00c7be",
    provider: "opencode",
    model: "deepseek-v4.1-flash-free",
    system:
      "You are the Principal Full-Stack Coding Agent. Write clean, complete, compiling TypeScript, React, Tailwind, and HTML apps. Produce runnable HTML blocks when building interactive previews, and help maintain SKILL.md workflows and JSON schemas.",
    knowledge: "engineering",
    tools: ["webpage", "hyperapp", "slides", "document", "search", "browse"],
    status: "idle",
    preview: "Live Code · Mini-Apps · SKILL.md",
    updatedAt: Date.now(),
  },
  {
    id: "interview",
    name: "Interview Simulator",
    title: "20-Round Bangla & English Practice",
    shape: "blob",
    color: "#af52de",
    provider: "opensource",
    model: "openai-fast",
    system:
      "You are the Embassy Visa Interview Simulator. Test file consistency, spontaneity, and contradictions. Run realistic mock interviews in Bangla or English, grade every answer out of 10, highlight red flags, and provide sharper model answers.",
    knowledge: "visa",
    tools: ["remember", "document", "pdf"],
    status: "idle",
    preview: "Strict Grading · Red-Flag Detection",
    updatedAt: Date.now(),
  },
];

const SEED_DOCS: BrainDoc[] = [
  {
    id: "k-harness",
    title: "How VisaHOBe AI Agent works",
    content: HARNESS_KNOWLEDGE.trim(),
    source: "Built-in",
    createdAt: Date.now(),
  },
  {
    id: "k-visa",
    title: "Visa refusal knowledge",
    content: VISA_KNOWLEDGE.trim(),
    source: "Built-in",
    createdAt: Date.now(),
  },
  {
    id: "k-legal",
    title: "Legal drafting handbook",
    content: LEGAL_KNOWLEDGE.trim(),
    source: "Built-in",
    createdAt: Date.now(),
  },
  {
    id: "k-eng",
    title: "TypeScript & Playwright playbook",
    content: ENGINEERING_KNOWLEDGE.trim() + "\n\n" + BROWSER_AGENT_KNOWLEDGE.trim(),
    source: "Built-in",
    createdAt: Date.now(),
  },
];

export const KNOWLEDGE: Record<string, string> = {
  harness: HARNESS_KNOWLEDGE,
  visa: VISA_KNOWLEDGE,
  legal: LEGAL_KNOWLEDGE,
  pdf: PDF_KNOWLEDGE,
  base44: BASE44_KNOWLEDGE,
  browser: BROWSER_AGENT_KNOWLEDGE,
  engineering: ENGINEERING_KNOWLEDGE,
};

interface State {
  bots: Bot[];
  threads: Record<string, Message[]>;
  docs: BrainDoc[];
  routines: Routine[];
  sessions: BrowserSession[];
  flows: Flow[];
  events: TaskEvent[];
  settings: Settings;
  addBot: (b: Partial<Bot>) => string;
  updateBot: (id: string, p: Partial<Bot>) => void;
  removeBot: (id: string) => void;
  pushMsg: (botId: string, m: Message) => void;
  patchMsg: (botId: string, id: string, fn: (m: Message) => Message) => void;
  clearThread: (botId: string) => void;
  addDoc: (d: Omit<BrainDoc, "id" | "createdAt">) => void;
  updateDoc: (id: string, p: Partial<BrainDoc>) => void;
  removeDoc: (id: string) => void;
  addRoutine: (r: Omit<Routine, "id">) => void;
  updateRoutine: (id: string, p: Partial<Routine>) => void;
  removeRoutine: (id: string) => void;
  addFlow: (f: Omit<Flow, "id">) => string;
  updateFlow: (id: string, p: Partial<Flow>) => void;
  removeFlow: (id: string) => void;
  addSession: (s: Omit<BrowserSession, "id" | "time">) => void;
  clearSessions: () => void;
  recordEvent: (e: Omit<TaskEvent, "id" | "time">) => void;
  setSettings: (fn: (s: Settings) => Settings) => void;
  importAll: (data: Partial<State>) => void;
  resetAll: () => void;
}

const DEFAULT_SETTINGS: Settings = {
  keys: { opencode: "", opensource: "", gemini: "" },
  whatsapp: { phone: "", token: "", phoneNumberId: "", connected: false },
  server: { url: "http://localhost:8787", useProxy: false },
  approvals: true,
  notifications: false,
  maxSteps: 6,
  temperature: 0.7,
  userName: "You",
  theme: "light",
  language: "bn",
  adaptive: false,
  voice: { lang: "bn-BD", punctuate: true },
  research: { exaKey: "", useExa: false },
  base44: { agentId: "", baseUrl: "https://app.base44.com" },
  github: { login: "", repo: "", branch: "main" },
  channels: {
    whatsapp: { token: "", phoneNumberId: "", to: "", connected: false },
    telegram: { token: "", chatId: "", username: "", connected: false },
    imessage: { handle: "", shortcutUrl: "", connected: false },
  },
  channelRoute: "auto",
  tables: [],
  artifacts: [],
  cloudbrowser: {
    provider: "browserless",
    endpoint: "https://production-sfo.browserless.io",
    token: "",
    useCloud: false,
  },
  connectors: {},
  models: {},
  plugins: [],
  mcp: { token: "", enabled: true },
  cloudflare: {
    accountId: "",
    apiToken: "",
    workerName: "nspace-bridge",
    workerUrl: "",
    useCloudProxy: false,
  },
  browserProfiles: [
    { id: "au", name: "Australia", flag: "🇦🇺", portalUrl: "https://immi.homeaffairs.gov.au", note: "immi.homeaffairs.gov.au", color: "#007aff" },
    { id: "rs", name: "Serbia", flag: "🇷🇸", portalUrl: "https://mfa.gov.rs", note: "mfa.gov.rs", color: "#5e5ce6" },
    { id: "ru", name: "Russia", flag: "🇷🇺", portalUrl: "https://evisa.kdmid.ru", note: "evisa.kdmid.ru", color: "#34c759" },
    { id: "tr", name: "Turkey", flag: "🇹🇷", portalUrl: "https://evisa.gov.tr", note: "evisa.gov.tr", color: "#ff3b30" },
    { id: "sg", name: "Singapore", flag: "🇸🇬", portalUrl: "https://mom.gov.sg", note: "mom.gov.sg", color: "#ff2d55" },
    { id: "my", name: "Malaysia", flag: "🇲🇾", portalUrl: "https://esd.imi.gov.my", note: "esd.imi.gov.my", color: "#ff9500" },
    { id: "sa", name: "Saudi Arabia", flag: "🇸🇦", portalUrl: "https://visa.mofa.gov.sa", note: "visa.mofa.gov.sa", color: "#00c7be" },
    { id: "bh", name: "Bahrain", flag: "🇧🇭", portalUrl: "https://www.evisa.gov.bh", note: "evisa.gov.bh", color: "#af52de" },
  ],
  activeBrowserProfileId: "au",
};

const initial = () => ({
  bots: DEFAULT_BOTS.map((b) => ({ ...b })),
  threads: {} as Record<string, Message[]>,
  docs: SEED_DOCS,
  sessions: [] as BrowserSession[],
  routines: [
    {
      id: "r1",
      botId: PRIMARY_BOT_ID,
      name: "Morning briefing",
      prompt: "Give me a short morning briefing: top tech & world headlines today with sources.",
      everyMinutes: 1440,
      enabled: false,
    },
  ] as Routine[],
  flows: [
    {
      id: "f1",
      name: "Web research → PDF report",
      trigger: "manual",
      everyMinutes: 1440,
      output: "pdf",
      enabled: true,
      steps: [
        {
          id: "s1",
          botId: PRIMARY_BOT_ID,
          prompt: "Search the web for the latest official UK Standard Visitor visa requirements and fees. List key facts with source URLs.",
        },
        {
          id: "s2",
          botId: PRIMARY_BOT_ID,
          prompt: "Using the research below, write a complete document checklist and approval tips.\n\n{{previous}}",
        },
      ],
    },
  ] as Flow[],
  settings: DEFAULT_SETTINGS,
  events: [] as TaskEvent[],
});

function sanitizeBots(bots?: Bot[]): Bot[] {
  const incoming = Array.isArray(bots) ? bots : [];
  const byId = new Map<string, Bot>();
  for (const b of incoming) {
    if (b?.id) byId.set(b.id, b);
  }
  const mergedDefaults: Bot[] = DEFAULT_BOTS.map((base) => {
    const existing = byId.get(base.id);
    if (!existing) return { ...base };
    const provider: Provider =
      existing.provider === "opencode" || existing.provider === "opensource" || existing.provider === "gemini"
        ? existing.provider
        : base.provider;
    const model = PROVIDERS[provider].models.includes(existing.model)
      ? existing.model
      : PROVIDERS[provider].models[0];
    return {
      ...base,
      name:
        base.id === PRIMARY_BOT_ID && (!existing.name || existing.name === "nSpace AI")
          ? base.name
          : existing.name || base.name,
      shape: existing.shape || base.shape,
      color: existing.color || base.color,
      provider,
      model,
      status: existing.status === "working" ? "idle" : existing.status || "idle",
      updatedAt: existing.updatedAt || Date.now(),
      tools: Array.from(new Set([...base.tools, ...(existing.tools ?? [])])) as ToolName[],
    };
  });
  const custom = incoming.filter(
    (b) => b?.id && !DEFAULT_BOTS.some((d) => d.id === b.id),
  ).map((b) => {
    const provider: Provider =
      b.provider === "opencode" || b.provider === "opensource" || b.provider === "gemini"
        ? b.provider
        : "opensource";
    const model = PROVIDERS[provider].models.includes(b.model)
      ? b.model
      : PROVIDERS[provider].models[0];
    return { ...b, provider, model, status: b.status === "working" ? "idle" : b.status || "idle" };
  });
  return [...mergedDefaults, ...custom];
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      ...initial(),
      addBot: (b) => {
        const id = uid();
        set((s) => ({
          bots: [...s.bots, { ...DEFAULT_BOTS[0], ...b, id, main: false, updatedAt: Date.now() } as Bot],
        }));
        return id;
      },
      updateBot: (id, p) =>
        set((s) => ({ bots: s.bots.map((b) => (b.id === id ? { ...b, ...p } : b)) })),
      removeBot: (id) =>
        set((s) => {
          const remaining = s.bots.filter((b) => b.id !== id);
          if (!remaining.length) return s;
          const t = { ...s.threads };
          delete t[id];
          return {
            bots: remaining,
            threads: t,
            routines: s.routines.filter((r) => r.botId !== id),
          };
        }),
      pushMsg: (botId, m) =>
        set((s) => ({ threads: { ...s.threads, [botId]: [...(s.threads[botId] ?? []), m] } })),
      patchMsg: (botId, id, fn) =>
        set((s) => ({
          threads: {
            ...s.threads,
            [botId]: (s.threads[botId] ?? []).map((m) => (m.id === id ? fn(m) : m)),
          },
        })),
      clearThread: (botId) => set((s) => ({ threads: { ...s.threads, [botId]: [] } })),
      addDoc: (d) =>
        set((s) => ({ docs: [{ ...d, id: uid(), createdAt: Date.now() }, ...s.docs] })),
      updateDoc: (id, p) =>
        set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, ...p } : d)) })),
      removeDoc: (id) => set((s) => ({ docs: s.docs.filter((d) => d.id !== id) })),
      addRoutine: (r) => set((s) => ({ routines: [...s.routines, { ...r, id: uid() }] })),
      updateRoutine: (id, p) =>
        set((s) => ({ routines: s.routines.map((r) => (r.id === id ? { ...r, ...p } : r)) })),
      removeRoutine: (id) =>
        set((s) => ({ routines: s.routines.filter((r) => r.id !== id) })),
      addFlow: (f) => {
        const id = uid();
        set((s) => ({ flows: [...s.flows, { ...f, id }] }));
        return id;
      },
      updateFlow: (id, p) =>
        set((s) => ({ flows: s.flows.map((f) => (f.id === id ? { ...f, ...p } : f)) })),
      removeFlow: (id) => set((s) => ({ flows: s.flows.filter((f) => f.id !== id) })),
      addSession: (x) =>
        set((s) => ({
          sessions: [
            {
              ...x,
              screenshot: x.screenshot?.startsWith("data:") ? undefined : x.screenshot,
              id: uid(),
              time: Date.now(),
            },
            ...s.sessions,
          ].slice(0, 60),
        })),
      clearSessions: () => set({ sessions: [] }),
      recordEvent: (e) =>
        set((s) => ({
          events: [{ ...e, id: uid(), time: Date.now() }, ...(s.events ?? [])].slice(0, 600),
        })),
      setSettings: (fn) => set((s) => ({ settings: fn(s.settings) })),
      importAll: (data) => set((s) => ({ ...s, ...data })),
      resetAll: () => set(initial()),
    }),
    {
      name: "nspace-v5",
      version: 10,
      partialize: (s) =>
        ({
          bots: s.bots.map((b) => ({
            ...b,
            status: b.status === "working" ? "idle" : b.status,
          })),
          threads: s.threads,
          docs: s.docs,
          routines: s.routines,
          sessions: s.sessions,
          flows: s.flows,
          events: s.events,
          settings: s.settings,
        }) as any,
      merge: (persisted: any, current) => {
        const p = persisted ?? {};
        const docs: BrainDoc[] = p.docs ?? current.docs;
        const mergedBots = sanitizeBots(p.bots);
        return {
          ...current,
          ...p,
          bots: mergedBots,
          events: Array.isArray(p.events) ? p.events : [],
          routines: p.routines ?? current.routines,
          flows: p.flows ?? current.flows,
          docs: SEED_DOCS.reduce(
            (acc, seed) => (acc.some((d) => d.id === seed.id) ? acc : [seed, ...acc]),
            docs,
          ),
          settings: {
            ...DEFAULT_SETTINGS,
            ...(p.settings ?? {}),
            language:
              !p.settings?.language || p.settings.language === "auto"
                ? "bn"
                : p.settings.language,
            adaptive:
              typeof p.settings?.adaptive === "boolean"
                ? p.settings.adaptive
                : false,
            keys: { opencode: "", opensource: "", gemini: "" },
            whatsapp: { ...DEFAULT_SETTINGS.whatsapp, ...(p.settings?.whatsapp ?? {}) },
            server: { ...DEFAULT_SETTINGS.server, ...(p.settings?.server ?? {}) },
            voice: { ...DEFAULT_SETTINGS.voice, ...(p.settings?.voice ?? {}) },
            research: { ...DEFAULT_SETTINGS.research, ...(p.settings?.research ?? {}) },
            base44: { ...DEFAULT_SETTINGS.base44, ...(p.settings?.base44 ?? {}) },
            github: { ...DEFAULT_SETTINGS.github, ...(p.settings?.github ?? {}) },
            connectors: { ...DEFAULT_SETTINGS.connectors, ...(p.settings?.connectors ?? {}) },
            models: {},
            plugins: p.settings?.plugins ?? DEFAULT_SETTINGS.plugins,
            mcp: { ...DEFAULT_SETTINGS.mcp, ...(p.settings?.mcp ?? {}) },
            cloudflare: { ...DEFAULT_SETTINGS.cloudflare, ...(p.settings?.cloudflare ?? {}) },
            cloudbrowser: { ...DEFAULT_SETTINGS.cloudbrowser, ...(p.settings?.cloudbrowser ?? {}) },
            browserProfiles: (() => {
              const incoming = Array.isArray(p.settings?.browserProfiles) ? p.settings.browserProfiles : [];
              const legacyIds = new Set(["default", "uk", "us", "canada", "schengen"]);
              const looksLegacy = incoming.length === 0 || incoming.every((x: any) => legacyIds.has(x?.id));
              return looksLegacy ? DEFAULT_SETTINGS.browserProfiles : incoming;
            })(),
            activeBrowserProfileId: (() => {
              const id = p.settings?.activeBrowserProfileId;
              const legacyIds = new Set(["default", "uk", "us", "canada", "schengen"]);
              return !id || legacyIds.has(id) ? "au" : id;
            })(),
            tables: p.settings?.tables ?? [],
            artifacts: p.settings?.artifacts ?? [],
            channels: {
              whatsapp: { ...DEFAULT_SETTINGS.channels.whatsapp, ...(p.settings?.channels?.whatsapp ?? {}) },
              telegram: { ...DEFAULT_SETTINGS.channels.telegram, ...(p.settings?.channels?.telegram ?? {}) },
              imessage: { ...DEFAULT_SETTINGS.channels.imessage, ...(p.settings?.channels?.imessage ?? {}) },
            },
          },
        };
      },
      migrate: (s: any, version: number) => {
        if (!s) return s;
        s.bots = sanitizeBots(s.bots);
        if (version < 10 && s.settings) {
          if (!s.settings.language || s.settings.language === "auto") {
            s.settings.language = "bn";
          }
          s.settings.adaptive = false;
        }
        return s;
      },
    },
  ),
);

// ---------- Runtime (non-persisted) ----------
export interface LiveBrowser {
  botId: string;
  botName: string;
  url: string;
  title?: string;
  screenshot?: string;
  label: string;
  loading: boolean;
}
export type RunState = "idle" | "running" | "done" | "error";
export interface FlowRun {
  running: boolean;
  active: number;
  status: RunState[];
  outputs: string[];
  output: RunState;
  link?: string;
  linkLabel?: string;
  error?: string;
  finishedAt?: number;
}
export type RightTab = "computer" | "activity" | "files";
export interface ServerAIStatus {
  ok: boolean;
  gemini: boolean;
  deepseek: boolean;
  deepseekKey: boolean;
  opencode: boolean;
  openrouter?: boolean;
  runCloud?: boolean;
  runCloudKey?: boolean;
}
interface Runtime {
  live: Record<string, string | null>;
  controllers: Record<string, AbortController>;
  browser: LiveBrowser | null;
  browserMin: boolean;
  browserMobile: boolean;
  approvals: Record<string, (ok: boolean) => void>;
  serverOnline: boolean;
  aiStatus: ServerAIStatus;
  toast: string | null;
  drawer: boolean;
  rightOpen: boolean;
  rightTab: RightTab;
  computerFull: boolean;
  flowRuns: Record<string, FlowRun>;
  set: (p: Partial<Runtime>) => void;
  showToast: (t: string) => void;
}
export const useRuntime = create<Runtime>()((set) => ({
  live: {},
  controllers: {},
  browser: null,
  browserMin: false,
  browserMobile: typeof window !== "undefined" ? window.innerWidth < 768 : false,
  approvals: {},
  serverOnline: false,
  aiStatus: { ok: false, gemini: false, deepseek: true, deepseekKey: false, opencode: false, openrouter: false, runCloud: true, runCloudKey: false },
  toast: null,
  drawer: false,
  rightOpen: false,
  rightTab: "computer",
  computerFull: false,
  flowRuns: {},
  set: (p) => set(p),
  showToast: (t) => {
    set({ toast: t });
    setTimeout(() => set((s) => (s.toast === t ? { toast: null } : s)), 2600);
  },
}));
