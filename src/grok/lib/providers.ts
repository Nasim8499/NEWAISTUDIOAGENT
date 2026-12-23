// @ts-nocheck
import type { Provider } from "./store";

export interface ChatMsg {
  role: "system" | "user" | "assistant";
  content: string;
}

interface Opts {
  provider: Provider;
  model: string;
  botId?: string;
  apiKey?: string;
  messages: ChatMsg[];
  agentId?: string;
  temperature?: number;
  signal?: AbortSignal;
  proxy?: string | null;
  proxyKey?: string | null;
  baseUrl?: string;
  onToken?: (t: string) => void;
  onReasoning?: (t: string) => void;
  images?: { mimeType: string; data: string }[];
}

async function readError(res: Response) {
  const txt = await res.text().catch(() => "");
  try {
    const j = JSON.parse(txt);
    const m = j?.error?.message || j?.message || j?.detail || j?.error || txt;
    return typeof m === "string" ? m : JSON.stringify(m);
  } catch {
    return txt || res.statusText;
  }
}

async function* sseLines(res: Response) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    for (const l of lines) if (l.startsWith("data:")) yield l.slice(5).trim();
  }
  if (buf.startsWith("data:")) yield buf.slice(5).trim();
}

export async function streamChat(o: Opts): Promise<string> {
  const messages = o.messages.reduce<ChatMsg[]>((acc, m) => {
    const last = acc[acc.length - 1];
    if (last && last.role === m.role && m.role !== "system") {
      last.content += "\n\n" + m.content;
    } else {
      acc.push({ ...m });
    }
    return acc;
  }, []);

  const res = await fetch("/api/chat", {
    method: "POST",
    signal: o.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: o.provider,
      model: o.model,
      botId: o.botId,
      messages,
      temperature: o.temperature ?? 0.7,
      ...(o.images?.length ? { images: o.images } : {}),
    }),
  });

  if (!res.ok) {
    throw new Error(await readError(res));
  }

  let full = "";
  for await (const data of sseLines(res)) {
    if (data === "[DONE]") break;
    try {
      const j = JSON.parse(data);
      if (j.error) throw new Error(String(j.error));
      if (j.reasoning) o.onReasoning?.(String(j.reasoning));
      if (j.text) {
        const chunk = String(j.text);
        full += chunk;
        o.onToken?.(chunk);
      }
    } catch (e) {
      if (e instanceof Error && e.message && !e.message.includes("JSON")) {
        throw e;
      }
    }
  }
  return full;
}

export async function testKey(provider: Provider): Promise<string> {
  const model =
    provider === "gemini"
      ? "gemini-helium"
      : provider === "opensource"
        ? "openrouter/free"
        : "deepseek-v4.1-flash-free";
  const out = await streamChat({
    provider,
    model,
    messages: [{ role: "user", content: "Reply with exactly: OK" }],
  });
  return out.trim() || "OK";
}

export async function discoverModels(provider: Provider): Promise<string[]> {
  if (provider === "gemini") return ["gemini-helium", "gemini-3.5-flash-lite"];
  if (provider === "opensource") {
    return [
      "openai-fast",
      "openrouter/free",
      "qwen/qwen3-coder:free",
      "nvidia/nemotron-3-ultra:free",
      "meta-llama/llama-4-scout:free",
    ];
  }
  return ["deepseek-v4.1-flash-free", "kimi-k3"];
}

export function modelChoices(_provider: Provider, curated: string[], discovered?: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of [...(discovered ?? []), ...curated]) {
    if (m && !seen.has(m)) {
      seen.add(m);
      out.push(m);
    }
  }
  return out;
}
