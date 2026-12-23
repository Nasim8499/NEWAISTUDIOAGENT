// @ts-nocheck
/** Plugins: any MCP or plain-HTTP endpoint the user adds, plus the click-to-copy bridge config. */

export interface Plugin {
  id: string;
  name: string;
  kind: "mcp" | "http";
  endpoint: string;
  method: "GET" | "POST";
  authHeader: string;
  authValue: string;
  note: string;
  addedAt: number;
}

export const newPlugin = (p: Partial<Plugin> = {}): Plugin => ({
  id: Math.random().toString(36).slice(2, 10),
  name: p.name || "New plugin",
  kind: p.kind || "mcp",
  endpoint: p.endpoint || "",
  method: p.method || "POST",
  authHeader: p.authHeader || "Authorization",
  authValue: p.authValue || "",
  note: p.note || "",
  addedAt: Date.now(),
});

export const mcpServerUrl = (settings: any) => {
  const cf = settings?.cloudflare ?? {};
  const base = (cf.workerUrl || "").replace(/\/$/, "");
  return base ? `${base}/mcp` : "";
};

export function mcpBridge(settings: any) {
  const origin = typeof location !== "undefined" ? location.origin : "https://nspacegrok.lovable.app";
  const cf = settings?.cloudflare ?? {};
  const endpoint = mcpServerUrl(settings) || `${origin}/mcp`;
  const token = settings?.mcp?.token || "";
  const local = (settings?.server?.url || "http://localhost:8787").replace(/\/$/, "");
  const config = {
    mcpServers: {
      nspace: {
        type: "http",
        url: endpoint,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    },
  };
  const paste = [
    "You are connected to my nSpace workspace (visa agency AI teammates).",
    `Bridge: ${endpoint}`,
    token ? `Token: ${token}` : "Token: (none — open Profile → Plugins to generate)",
    `Local proxy: ${local}/proxy`,
    "Available tools: nspace_status, nspace_chat, exa_search, nspace_fetch.",
    "Use nspace_fetch for any HTTPS API call, exa_search for research and nspace_chat for a Gemini answer.",
  ].join("\n");
  const gemini = [
    "nSpace MCP bridge — connect to my workspace.",
    "Endpoint (HTTP, JSON-RPC 2.0): " + endpoint,
    "Header: Authorization: Bearer " + (token || "<generate a token in Profile first>"),
    "Flow: initialize -> tools/list -> tools/call.",
    "Tools: nspace_status, nspace_chat (Gemini, real time), exa_search (Exa AI), nspace_fetch (any HTTPS API).",
  ].join("\n");
  return { endpoint, token, local, config: JSON.stringify(config, null, 2), paste, gemini, live: !!mcpServerUrl(settings) };
}

const headersFor = (p: Plugin) => {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (p.authHeader && p.authValue) h[p.authHeader] = p.authValue;
  return h;
};

/** Live check: MCP handshake + tools/list, or a plain HTTP request. */
export async function testPlugin(p: Plugin): Promise<string> {
  if (!/^https?:\/\//i.test(p.endpoint)) throw new Error("Endpoint must start with http(s)://");
  if (p.kind === "mcp") {
    const post = (body: any) =>
      fetch(p.endpoint, { method: "POST", headers: headersFor(p), body: JSON.stringify(body) });
    const init = await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "nSpace", version: "3.0" } } });
    const ij = await init.json().catch(() => ({}));
    if (!init.ok) throw new Error(`${init.status} · ${ij?.error?.message || init.statusText}`);
    const list = await post({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    const lj = await list.json().catch(() => ({}));
    const n = lj?.result?.tools?.length ?? 0;
    return `${ij?.result?.serverInfo?.name || "MCP server"} · ${n} tools`;
  }
  const r = await fetch(p.endpoint, { method: p.method || "GET", headers: headersFor(p) });
  const text = await r.text().catch(() => "");
  if (!r.ok) throw new Error(`${r.status} · ${text.slice(0, 120) || r.statusText}`);
  return `HTTP ${r.status} · ${text.slice(0, 70).replace(/\s+/g, " ")}`;
}
