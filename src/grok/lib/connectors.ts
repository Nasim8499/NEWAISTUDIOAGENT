// @ts-nocheck
/**
 * Connector catalogue + real clients.
 * Everything here runs in the browser, so each connector carries a live "Test"
 * that hits the provider's own API. Providers that block browser CORS are marked
 * with a note and can be routed through the local Playwright proxy server.
 */

export interface ConnField {
  key: string; label: string; placeholder?: string; secret?: boolean; optional?: boolean; hint?: string;
}

export interface Connector {
  id: string; name: string; glyph: string; color: string;
  group: "AI models" | "Research" | "Developer" | "Messaging" | "Data" | "Payments" | "Automation";
  blurb: string; docs: string; fields: ConnField[];
  test?: (v: Record<string, string>) => Promise<string>;
}

/* ------------------------------------------------------------------ http */
async function errText(r: Response) {
  const t = await r.text().catch(() => "");
  try {
    const j = JSON.parse(t);
    return String(j?.error?.message ?? j?.error ?? j?.message ?? j?.detail ?? j?.description ?? t);
  } catch { return t || r.statusText; }
}

async function api(url: string, init: RequestInit = {}) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${r.status} ${String(await errText(r)).slice(0, 150)}`);
  return r.json();
}

const bearer = (v: string) => ({ Authorization: `Bearer ${v}`, "Content-Type": "application/json" });
const need = (v: Record<string, string>, k: string) => {
  const x = (v[k] ?? "").trim();
  if (!x) throw new Error(`${k} is required`);
  return x;
};

/* ---------------------------------------------------------------- github */
const GH = "https://api.github.com";

export async function gh<T = any>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  return api(`${GH}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

export const ghUser = (token: string) => gh<{ login: string; name?: string; avatar_url: string }>("/user", token);

export const ghRepos = (token: string) =>
  gh<any[]>("/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member", token);

export const ghRepo = (token: string, repo: string) => gh<any>(`/repos/${repo}`, token);

export const ghBranches = (token: string, repo: string) => gh<any[]>(`/repos/${repo}/branches?per_page=100`, token);

export const ghCommits = (token: string, repo: string, branch?: string) =>
  gh<any[]>(`/repos/${repo}/commits?per_page=12${branch ? `&sha=${encodeURIComponent(branch)}` : ""}`, token);

export const ghContents = (token: string, repo: string, path = "", ref?: string) =>
  gh<any>(`/repos/${repo}/contents/${path}${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`, token);

export const ghSearchRepos = (token: string, q: string) =>
  gh<{ items: any[] }>(`/search/repositories?q=${encodeURIComponent(q)}&per_page=30`, token);

/* unicode-safe base64 helpers (GitHub contents API) */
export function b64encode(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}
export function b64decode(b64: string) {
  const bin = atob((b64 ?? "").replace(/\s/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export async function ghReadFile(token: string, repo: string, path: string, ref?: string) {
  const j = await ghContents(token, repo, path, ref);
  if (Array.isArray(j)) return { kind: "dir" as const, items: j };
  return { kind: "file" as const, path: j.path, sha: j.sha, size: j.size, content: b64decode(j.content ?? "") };
}

export async function ghWriteFile(token: string, repo: string, path: string, content: string, message: string, sha?: string, branch?: string) {
  const j = await gh<any>(`/repos/${repo}/contents/${path}`, token, {
    method: "PUT",
    body: JSON.stringify({ message, content: b64encode(content), ...(sha ? { sha } : {}), ...(branch ? { branch } : {}) }),
  });
  return j;
}

/* ------------------------------------------------------------- catalogue */
export const CONNECTORS: Connector[] = [
  {
    id: "github", name: "GitHub", glyph: "GH", color: "#24292f", group: "Developer",
    blurb: "Connect your account, pick any repo and give tasks to update it.",
    docs: "https://github.com/settings/tokens",
    fields: [{ key: "token", label: "Personal access token", placeholder: "ghp_… / github_pat_…", secret: true, hint: "classic: repo scope · fine-grained: Contents + Metadata (read & write)" }],
    test: async (v) => { const u = await ghUser(need(v, "token")); return `@${u.login}`; },
  },
  {
    id: "gemini", name: "Google Gemini", glyph: "G", color: "#1a73e8", group: "AI models",
    blurb: "Every Gemini model your key can reach, including the newest Flash and agentic builds.",
    docs: "https://aistudio.google.com/apikey",
    fields: [{ key: "key", label: "AI Studio API key", placeholder: "AIza…", secret: true }],
    test: async (v) => {
      const j = await api(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(need(v, "key"))}`);
      return `${j?.models?.length ?? 0} models reachable`;
    },
  },
  {
    id: "openai", name: "OpenAI", glyph: "AI", color: "#10a37f", group: "AI models",
    blurb: "GPT and reasoning models with live model discovery.",
    docs: "https://platform.openai.com/api-keys",
    fields: [{ key: "key", label: "API key", placeholder: "sk-…", secret: true }],
    test: async (v) => { const j = await api("https://api.openai.com/v1/models", { headers: bearer(need(v, "key")) }); return `${j?.data?.length ?? 0} models`; },
  },
  {
    id: "deepseek", name: "DeepSeek", glyph: "DS", color: "#4d6bfe", group: "AI models",
    blurb: "deepseek-chat and the reasoner for deep research.",
    docs: "https://platform.deepseek.com/api_keys",
    fields: [{ key: "key", label: "API key", placeholder: "sk-…", secret: true }],
    test: async (v) => { const j = await api("https://api.deepseek.com/models", { headers: bearer(need(v, "key")) }); return `${j?.data?.length ?? 0} models`; },
  },
  {
    id: "mistral", name: "Mistral", glyph: "M", color: "#fa520f", group: "AI models",
    blurb: "Mistral chat, code and Agents API.",
    docs: "https://console.mistral.ai/api-keys",
    fields: [{ key: "key", label: "API key", secret: true }],
    test: async (v) => { const j = await api("https://api.mistral.ai/v1/models", { headers: bearer(need(v, "key")) }); return `${j?.data?.length ?? 0} models`; },
  },
  {
    id: "base44", name: "Base44 Superagent", glyph: "B44", color: "#5e5ce6", group: "AI models",
    blurb: "Your own Base44 Superagent as a teammate — paste its API key and agent id.",
    docs: "https://docs.base44.com/Getting-Started/ai-agent",
    fields: [
      { key: "key", label: "API key", secret: true },
      { key: "agentId", label: "Superagent id", placeholder: "6aff…" },
      { key: "baseUrl", label: "Base URL", placeholder: "https://app.base44.com", optional: true },
    ],
    test: async (v) => {
      const base = (v.baseUrl || "https://app.base44.com").replace(/\/$/, "");
      const j = await api(`${base}/api/agents/${need(v, "agentId")}/conversations`, { headers: { api_key: need(v, "key"), "Content-Type": "application/json" } });
      const list = Array.isArray(j) ? j : j?.conversations ?? j?.data ?? [];
      return `Agent reachable · ${list.length} conversation(s)`;
    },
  },
  {
    id: "exa", name: "Exa AI", glyph: "EX", color: "#1f6feb", group: "Research",
    blurb: "Neural web research — finds pages by meaning, returns clean content for citations.",
    docs: "https://dashboard.exa.ai/api-keys",
    fields: [{ key: "key", label: "Exa API key", secret: true }],
    test: async (v) => {
      const j = await api("https://api.exa.ai/search", { method: "POST", headers: { "x-api-key": need(v, "key"), "Content-Type": "application/json" }, body: JSON.stringify({ query: "nSpace visa agency", numResults: 1 }) });
      return `Search OK · ${j?.results?.length ?? 0} result`;
    },
  },
  {
    id: "openrouter", name: "OpenRouter", glyph: "OR", color: "#6467f2", group: "AI models",
    blurb: "One key for hundreds of models from every lab.",
    docs: "https://openrouter.ai/keys",
    fields: [{ key: "key", label: "API key", placeholder: "sk-or-…", secret: true, optional: true }],
    test: async (v) => { const j = await api("https://openrouter.ai/api/v1/models"); return `${j?.data?.length ?? 0} models listed`; },
  },
  {
    id: "groq", name: "Groq", glyph: "GQ", color: "#f55036", group: "AI models",
    blurb: "Ultra-fast Llama, Qwen and Whisper inference.",
    docs: "https://console.groq.com/keys",
    fields: [{ key: "key", label: "API key", placeholder: "gsk_…", secret: true }],
    test: async (v) => { const j = await api("https://api.groq.com/openai/v1/models", { headers: bearer(need(v, "key")) }); return `${j?.data?.length ?? 0} models`; },
  },
  {
    id: "telegram", name: "Telegram", glyph: "TG", color: "#229ed9", group: "Messaging",
    blurb: "Agents message you or a group through your own bot.",
    docs: "https://core.telegram.org/bots#botfather",
    fields: [{ key: "token", label: "Bot token", placeholder: "123456:ABC…", secret: true }, { key: "chatId", label: "Chat id", placeholder: "123456789", optional: true }],
    test: async (v) => { const j = await api(`https://api.telegram.org/bot${need(v, "token")}/getMe`); return `@${j?.result?.username}`; },
  },
  {
    id: "slack", name: "Slack", glyph: "SL", color: "#4a154b", group: "Messaging",
    blurb: "Incoming webhook: send finished tasks and PDFs to a channel.",
    docs: "https://api.slack.com/messaging/webhooks",
    fields: [{ key: "webhook", label: "Webhook URL", placeholder: "https://hooks.slack.com/services/…", secret: true }],
    test: async (v) => { const r = await fetch(need(v, "webhook"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "✅ nSpace connector test" }) }); if (!r.ok) throw new Error(`${r.status} ${await errText(r)}`); return "Webhook accepted"; },
  },
  {
    id: "whatsapp", name: "WhatsApp Cloud", glyph: "WA", color: "#25d366", group: "Messaging",
    blurb: "Automatic sending through Meta's Cloud API.",
    docs: "https://developers.facebook.com/docs/whatsapp/cloud-api",
    fields: [{ key: "token", label: "Access token", secret: true }, { key: "phoneId", label: "Phone number id" }, { key: "to", label: "Your number", placeholder: "8801…", optional: true }],
    test: async (v) => { const j = await api(`https://graph.facebook.com/v21.0/${need(v, "phoneId")}?fields=display_phone_number`, { headers: bearer(need(v, "token")) }); return j?.display_phone_number ?? "OK"; },
  },
  {
    id: "notion", name: "Notion", glyph: "N", color: "#111111", group: "Data",
    blurb: "Read and write pages and databases from an agent task.",
    docs: "https://www.notion.so/my-integrations",
    fields: [{ key: "token", label: "Integration token", placeholder: "ntn_… / secret_…", secret: true }],
    test: async (v) => {
      const j = await api("https://api.notion.com/v1/users/me", { headers: { ...bearer(need(v, "token")), "Notion-Version": "2022-06-28" } });
      return j?.name ?? j?.bot?.owner?.type ?? "Connected";
    },
  },
  {
    id: "supabase", name: "Supabase", glyph: "SB", color: "#3ecf8e", group: "Data",
    blurb: "Your Lovable Cloud database — tables, auth and storage.",
    docs: "https://supabase.com/dashboard/project/_/settings/api",
    fields: [{ key: "url", label: "Project URL", placeholder: "https://xxxx.supabase.co" }, { key: "anonKey", label: "Anon / publishable key", secret: true }],
    test: async (v) => { const r = await fetch(`${need(v, "url").replace(/\/$/, "")}/rest/v1/`, { headers: { apikey: need(v, "anonKey") } }); if (!r.ok) throw new Error(`${r.status} ${await errText(r)}`); return "REST reachable"; },
  },
  {
    id: "google", name: "Google Workspace", glyph: "G", color: "#4285f4", group: "Data",
    blurb: "Gmail, Google Docs and Drive — one-tap connect from the Workspace screen.",
    docs: "https://console.cloud.google.com/apis/credentials",
    fields: [{ key: "clientId", label: "OAuth client id", placeholder: "….apps.googleusercontent.com" }, { key: "clientSecret", label: "Client secret", secret: true, optional: true }],
    test: async () => { throw new Error("Open Workspace in the sidebar and tap Connect — it uses the same client id with Google one-tap sign-in"); },
  },
  {
    id: "resend", name: "Resend", glyph: "RE", color: "#111111", group: "Automation",
    blurb: "Transactional email: send a task result to your inbox automatically.",
    docs: "https://resend.com/api-keys",
    fields: [{ key: "key", label: "API key", placeholder: "re_…", secret: true }],
    test: async (v) => { const j = await api("https://api.resend.com/domains", { headers: bearer(need(v, "key")) }); return `${j?.data?.length ?? 0} domain(s)`; },
  },
  {
    id: "firecrawl", name: "Firecrawl", glyph: "FC", color: "#ff5c1a", group: "Research",
    blurb: "Crawl a site and turn pages into clean markdown for the Brain.",
    docs: "https://firecrawl.dev/app/api-keys",
    fields: [{ key: "key", label: "API key", placeholder: "fc-…", secret: true }],
    test: async (v) => {
      const j = await api("https://api.firecrawl.dev/v1/scrape", { method: "POST", headers: bearer(need(v, "key")), body: JSON.stringify({ url: "https://example.com", formats: ["markdown"] }) });
      return j?.success ? "Scrape OK" : "Reachable";
    },
  },
  {
    id: "vercel", name: "Vercel", glyph: "▲", color: "#000000", group: "Developer",
    blurb: "Deployments and domains for your front-ends.",
    docs: "https://vercel.com/account/tokens",
    fields: [{ key: "token", label: "Access token", secret: true }],
    test: async (v) => { const j = await api("https://api.vercel.com/v2/user", { headers: bearer(need(v, "token")) }); return j?.user?.username ?? "Connected"; },
  },
  {
    id: "stripe", name: "Stripe", glyph: "S", color: "#635bff", group: "Payments",
    blurb: "Read balance and payment links for visa service invoices.",
    docs: "https://dashboard.stripe.com/apikeys",
    fields: [{ key: "key", label: "Secret key", placeholder: "sk_live_… / sk_test_…", secret: true }],
    test: async (v) => { const j = await api("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${need(v, "key")}` } }); return `${j?.available?.length ?? 0} balance line(s)`; },
  },
  {
    id: "cloudflare", name: "Cloudflare Workers", glyph: "CF", color: "#f38020", group: "Developer",
    blurb: "Deploy the cloud bridge: CORS proxy + /mcp endpoint that works everywhere.",
    docs: "https://dash.cloudflare.com/profile/api-tokens",
    fields: [
      { key: "accountId", label: "Account ID", placeholder: "023e105f4ecef8ad9ca31a8372d0c353" },
      { key: "apiToken", label: "API token", placeholder: "Workers Scripts:Edit", secret: true },
    ],
    test: async (v) => {
      const r = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", { headers: { Authorization: `Bearer ${v.apiToken}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.success === false) throw new Error(j?.errors?.[0]?.message || `${r.status} ${r.statusText}`);
      return `Token valid · ${j?.result?.status ?? "active"}`;
    },
  },
  {
    id: "playwright", name: "Playwright server", glyph: "PW", color: "#2e8b57", group: "Automation",
    blurb: "The local browser computer: real clicks, typing and live screenshots.",
    docs: "https://playwright.dev",
    fields: [{ key: "url", label: "Server URL", placeholder: "http://localhost:8787" }],
    test: async (v) => { const r = await fetch(`${need(v, "url").replace(/\/$/, "")}/health`); if (!r.ok) throw new Error(`${r.status}`); return "Browser server online"; },
  },
];

export const connectorById = (id: string) => CONNECTORS.find((c) => c.id === id);

/** Credentials for a connector, merged with the canonical settings slots. */
export function connValues(settings: any, id: string): Record<string, string> {
  const stored = settings?.connectors?.[id] ?? {};
  if (id === "github") return { token: stored.token || "", ...stored };
  if (id === "gemini") return { key: stored.key || settings?.keys?.gemini || "", ...stored };
  if (id === "openai") return { key: stored.key || settings?.keys?.openai || "", ...stored };
  if (id === "deepseek") return { key: stored.key || settings?.keys?.deepseek || "", ...stored };
  if (id === "mistral") return { key: stored.key || settings?.keys?.mistral || "", ...stored };
  if (id === "exa") return { key: stored.key || settings?.research?.exaKey || "", ...stored };
  if (id === "base44") return { key: stored.key || settings?.keys?.base44 || "", agentId: stored.agentId || settings?.base44?.agentId || "", baseUrl: stored.baseUrl || settings?.base44?.baseUrl || "", ...stored };
  if (id === "whatsapp") return { token: stored.token || settings?.whatsapp?.token || "", phoneId: stored.phoneId || settings?.whatsapp?.phoneNumberId || "", to: stored.to || settings?.whatsapp?.phone || "", ...stored };
  if (id === "playwright") return { url: stored.url || settings?.server?.url || "http://localhost:8787", ...stored };
  return stored;
}

/** Is this connector ready to use? */
export function connReady(settings: any, id: string): boolean {
  if (id === "google") {
    const g = settings?.connectors?.google ?? {};
    return !!(g.token && (g.expiresAt ?? 0) > Date.now());
  }
  const v = connValues(settings, id);
  const c = connectorById(id);
  if (!c) return false;
  return c.fields.filter((f) => !f.optional).every((f) => (v[f.key] ?? "").trim().length > 0);
}

/** Exa neural search — used by the research tool when a key exists. */
export async function exaSearch(apiKey: string, query: string, numResults = 6) {
  const j = await api("https://api.exa.ai/search", {
    method: "POST",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ query, numResults, type: "auto", contents: { text: { maxCharacters: 1400 } } }),
  });
  const results = (j?.results ?? []) as any[];
  return {
    results,
    text: results.map((r, i) => `${i + 1}. ${r.title ?? r.url}\n   ${r.url}\n   ${String(r.text ?? r.summary ?? "").replace(/\s+/g, " ").slice(0, 900)}`).join("\n\n") || "No results",
  };
}

/** Send a plain text message through whichever messaging connector is connected. */
export async function sendViaConnector(settings: any, text: string): Promise<string> {
  const tg = connValues(settings, "telegram");
  if (tg.token && tg.chatId) {
    await api(`https://api.telegram.org/bot${tg.token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: tg.chatId, text: text.slice(0, 4000) }) });
    return "Sent to Telegram";
  }
  const sl = connValues(settings, "slack");
  if (sl.webhook) {
    const r = await fetch(sl.webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 3900) }) });
    if (!r.ok) throw new Error(`Slack ${r.status}`);
    return "Sent to Slack";
  }
  const wa = connValues(settings, "whatsapp");
  if (wa.token && wa.phoneId && wa.to) {
    await api(`https://graph.facebook.com/v21.0/${wa.phoneId}/messages`, { method: "POST", headers: bearer(wa.token), body: JSON.stringify({ messaging_product: "whatsapp", to: wa.to.replace(/\D/g, ""), type: "text", text: { body: text.slice(0, 4000) } }) });
    return "Sent to WhatsApp";
  }
  throw new Error("No messaging connector is connected yet");
}
