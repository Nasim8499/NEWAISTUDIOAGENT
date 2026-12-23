// @ts-nocheck
/** Cloudflare Workers bridge: deploy a CORS proxy + MCP bridge from the browser using an API token. */

const API = "https://api.cloudflare.com/client/v4";

export interface CfConfig {
  accountId: string;
  apiToken: string;
  workerName: string;
  workerUrl: string;
  useCloudProxy?: boolean;
}

async function cf(cfg: CfConfig, path: string, init: RequestInit = {}) {
  if (!cfg.apiToken) throw new Error("Add a Cloudflare API token first");
  const r = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${cfg.apiToken}`, ...(init.headers as any) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) {
    const msg = j?.errors?.[0]?.message || `${r.status} ${r.statusText}`;
    throw new Error(msg);
  }
  return j.result;
}

export const cfVerify = (cfg: CfConfig) => cf(cfg, "/user/tokens/verify");
export const cfAccounts = (cfg: CfConfig) => cf(cfg, "/accounts?per_page=20");
export const cfScripts = (cfg: CfConfig) => cf(cfg, `/accounts/${cfg.accountId}/workers/scripts`);
export const cfSubdomain = (cfg: CfConfig) => cf(cfg, `/accounts/${cfg.accountId}/workers/subdomain`);

const workerSource = (secret: string, token: string, keys: { gemini?: string; exa?: string } = {}) => `// nSpace bridge — CORS proxy + MCP-style JSON-RPC endpoint.
const SECRET = ${JSON.stringify(secret)};
const APP_TOKEN = ${JSON.stringify(token)};
const GEMINI_KEY = ${JSON.stringify(keys.gemini || "")};
const EXA_KEY = ${JSON.stringify(keys.exa || "")};
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const TOOLS = [
  { name: "nspace_status", description: "Bridge health and available nSpace capabilities.", inputSchema: { type: "object", properties: {} } },
  { name: "nspace_fetch", description: "Call any HTTPS API through the bridge (CORS-free).", inputSchema: { type: "object", properties: { url: { type: "string" }, method: { type: "string" }, headers: { type: "object" }, body: { type: "string" } }, required: ["url"] } },
  { name: "exa_search", description: "Neural web search through Exa AI.", inputSchema: { type: "object", properties: { query: { type: "string" }, numResults: { type: "number" } }, required: ["query"] } },
  { name: "nspace_chat", description: "Ask Gemini in real time with my own paid API key.", inputSchema: { type: "object", properties: { prompt: { type: "string" }, model: { type: "string" } }, required: ["prompt"] } },
];

async function geminiChat(env, args) {
  const key = GEMINI_KEY || env.GEMINI_API_KEY || "";
  if (!key) throw new Error("No Gemini key on this bridge — redeploy from Profile with your Gemini API key");
  const models = [args.model, "gemini-3.8-flash", "gemini-2.5-flash"].filter(Boolean);
  let last = "";
  for (const m of models) {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent?key=" + key, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: String(args.prompt || "") }] }], generationConfig: { temperature: 0.4 } }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
      return { model: m, text: parts.map((p) => p.text || "").join("") };
    }
    last = (j.error && j.error.message) || String(r.status);
  }
  throw new Error(last || "Gemini call failed");
}

async function exa(env, args) {
  const key = EXA_KEY || env.EXA_API_KEY || "";
  if (!key) throw new Error("EXA_API_KEY is not set on this worker");
  const r = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify({ query: args.query, numResults: args.numResults || 5, contents: { text: { maxCharacters: 900 } } }),
  });
  return await r.json();
}

async function callTool(env, name, args) {
  if (name === "nspace_status") return { ok: true, bridge: "nspace", tools: TOOLS.map((t) => t.name) };
  if (name === "nspace_fetch") {
    if (!/^https:\/\//i.test(String(args.url || ""))) throw new Error("https only");
    const r = await fetch(args.url, { method: args.method || "GET", headers: args.headers || {}, body: args.body });
    const text = await r.text();
    return { status: r.status, body: text.slice(0, 20000) };
  }
  if (name === "exa_search") return await exa(env, args);
  if (name === "nspace_chat") return await geminiChat(env, args);
  throw new Error("Unknown tool: " + name);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (url.pathname === "/health") return json({ ok: true, bridge: "nspace", version: 2 });

    if (url.pathname === "/mcp" || url.pathname === "/mcp/") {
      const auth = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (APP_TOKEN && auth !== APP_TOKEN) return json({ error: "unauthorized", hint: "send Authorization: Bearer <token>" }, 401);
      if (req.method === "GET") return json({ ok: true, protocol: "mcp", tools: TOOLS });
      let body = {};
      try { body = await req.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
      const { id = null, method, params = {} } = body || {};
      try {
        if (method === "initialize") return json({ jsonrpc: "2.0", id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "nspace-bridge", version: "2.0.0" } } });
        if (method === "tools/list") return json({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
        if (method === "tools/call") {
          const out = await callTool(env, params.name, params.arguments || {});
          return json({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out) }] } });
        }
        return json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
      } catch (e) {
        return json({ jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: String(e.message || e) }] } });
      }
    }

    if (url.pathname !== "/proxy") return json({ ok: true, hint: "POST /proxy {url,method,headers,body,key} or POST /mcp" });
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    let body = {};
    try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
    if (SECRET && body.key !== SECRET) return json({ error: "unauthorized" }, 401);
    const target = String(body.url || "");
    if (!/^https:\/\//i.test(target)) return json({ error: "https target required" }, 400);
    const res = await fetch(target, { method: body.method || "POST", headers: body.headers || {}, body: body.body });
    const out = await res.text();
    return new Response(out, { status: res.status, headers: { ...CORS, "Content-Type": res.headers.get("content-type") || "application/json" } });
  },
};
`;

/** Deploy (or overwrite) the bridge worker and return its public URL. */
export async function cfDeployBridge(cfg: CfConfig, secret: string, appToken: string, keys: { gemini?: string; exa?: string } = {}): Promise<{ url: string; name: string }> {
  const name = (cfg.workerName || "nspace-bridge").toLowerCase().replace(/[^a-z0-9-]/g, "-");
  const meta = { main_module: "worker.mjs", compatibility_date: new Date().toISOString().slice(0, 10) };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(meta)], { type: "application/json" }));
  form.append("worker.mjs", new Blob([workerSource(secret, appToken, keys)], { type: "application/javascript+module" }), "worker.mjs");
  await cf(cfg, `/accounts/${cfg.accountId}/workers/scripts/${name}`, { method: "PUT", body: form });

  let sub = "";
  try { const s = await cfSubdomain(cfg); sub = s?.subdomain || ""; } catch { /* workers.dev may be off */ }
  const url = sub ? `https://${name}.${sub}.workers.dev` : cfg.workerUrl || "";
  return { url, name };
}

export async function cfHealth(url: string): Promise<boolean> {
  if (!url) return false;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(`${url.replace(/\/$/, "")}/health`, { signal: ctl.signal });
    clearTimeout(t);
    const j = await r.json().catch(() => ({}));
    return !!j?.ok;
  } catch { return false; }
}
