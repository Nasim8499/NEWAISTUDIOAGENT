import { createFileRoute } from "@tanstack/react-router";
import {
  formatGeminiError,
  getGeminiClient,
  resolveGeminiModel,
} from "@/lib/gemini.server";
import { buildAgentBrainContext } from "@/lib/visa-brain.server";

interface IncomingMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  provider?: "opencode" | "opensource" | "deepseek" | "gemini";
  model?: string;
  botId?: string;
  messages?: IncomingMessage[];
  temperature?: number;
  images?: { mimeType: string; data: string }[];
}

function encodeSse(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function sseResponse(
  streamFn: (send: (p: Record<string, unknown>) => void) => Promise<void>,
  signal: AbortSignal,
): Response {
  const doneChunk = new TextEncoder().encode("data: [DONE]\n\n");
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (p: Record<string, unknown>) => {
        if (signal.aborted) return;
        try {
          controller.enqueue(encodeSse(p));
        } catch {
          // stream closed
        }
      };
      try {
        await streamFn(send);
        if (!signal.aborted) controller.enqueue(doneChunk);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Upstream request failed";
        send({ error: message });
      } finally {
        try {
          controller.close();
        } catch {
          // closed
        }
      }
    },
  });

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

async function streamOpenAiCompatible(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  signal: AbortSignal,
  send: (p: Record<string, unknown>) => void,
) {
  const timeoutSignal = AbortSignal.timeout(45_000);
  const combinedSignal =
    typeof AbortSignal.any === "function"
      ? AbortSignal.any([signal, timeoutSignal])
      : signal;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: combinedSignal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    let msg = errText || `Request failed (${res.status})`;
    try {
      const j = JSON.parse(errText) as {
        error?: { message?: string; code?: string } | string;
        message?: string;
      };
      msg =
        (typeof j.error === "object" ? j.error?.message : j.error) ||
        j.message ||
        msg;
    } catch {
      // keep raw
    }
    if (res.status === 402 || res.status === 429) {
      throw new Error(
        msg.length <= 240
          ? msg
          : "Free provider rate limit reached. Please wait briefly or configure OPENCODE_API_KEY / OPENROUTER_API_KEY in Settings > Secrets.",
      );
    }
    throw new Error(msg);
  }

  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buf = "";

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    try {
      const j = JSON.parse(data) as {
        choices?: {
          delta?: { content?: string; reasoning_content?: string };
          message?: { content?: string };
        }[];
      };
      const delta = j.choices?.[0]?.delta;
      if (delta?.reasoning_content) {
        send({ reasoning: delta.reasoning_content });
      }
      if (delta?.content) {
        send({ text: delta.content });
      } else if (j.choices?.[0]?.message?.content) {
        send({ text: j.choices[0].message.content });
      }
    } catch {
      // ignore partial chunk
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    // Handle both newline-delimited SSE and concatenated `data: {...}data: {...}` chunks
    const parts = buf.split(/\r?\n|(?=data:\s*\{)|(?=data:\s*\[DONE\])/);
    buf = parts.pop() ?? "";
    for (const part of parts) {
      if (part.trim()) processLine(part);
    }
  }
  if (buf.trim()) processLine(buf);
}

let cachedPollinationsModel: { model: string; expiresAt: number } | null = null;

async function getLivePollinationsModel(): Promise<string> {
  if (cachedPollinationsModel && cachedPollinationsModel.expiresAt > Date.now()) {
    return cachedPollinationsModel.model;
  }
  try {
    const res = await fetch("https://text.pollinations.ai/models", {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const list = (await res.json()) as { name?: string; tier?: string }[];
      const anon =
        list.find((m) => m.tier === "anonymous" && m.name) ??
        list.find((m) => m.name === "openai-fast") ??
        list[0];
      if (anon?.name) {
        cachedPollinationsModel = {
          model: anon.name,
          expiresAt: Date.now() + 10 * 60 * 1000,
        };
        return anon.name;
      }
    }
  } catch {
    // default below
  }
  return "openai-fast";
}

async function quickWebResearch(query: string): Promise<string> {
  const clean = query.replace(/\s+/g, " ").trim().slice(0, 180);
  if (!clean) return "";
  const results: { title: string; url: string; snippet: string }[] = [];

  try {
    const ddg = await fetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(clean)}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; VisaHOBeAgent/1.0)",
          Accept: "text/html",
        },
        signal: AbortSignal.timeout(5000),
      },
    );
    if (ddg.ok) {
      const html = await ddg.text();
      const blocks = html.split(/class="result__body"/).slice(1, 7);
      for (const block of blocks) {
        const linkMatch = block.match(
          /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/,
        );
        if (!linkMatch) continue;
        let url = linkMatch[1] ?? "";
        if (url.includes("uddg=")) {
          try {
            const parsed = new URL(url.startsWith("//") ? "https:" + url : url);
            url = parsed.searchParams.get("uddg") || url;
          } catch {
            // keep raw
          }
        } else if (url.startsWith("//")) {
          url = "https:" + url;
        }
        const title = (linkMatch[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        const snippetMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/);
        const snippet = (snippetMatch?.[1] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        if (title && /^https?:\/\//i.test(url)) {
          results.push({ title, url, snippet });
        }
      }
    }
  } catch {
    // try Wikipedia fallback
  }

  if (!results.length) {
    try {
      const wiki = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(clean)}&format=json&srlimit=5`,
        { signal: AbortSignal.timeout(4500) },
      );
      if (wiki.ok) {
        const data = (await wiki.json()) as {
          query?: { search?: { title: string; snippet: string }[] };
        };
        for (const item of data.query?.search ?? []) {
          results.push({
            title: item.title,
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`,
            snippet: item.snippet.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
          });
        }
      }
    } catch {
      // ignore
    }
  }

  if (!results.length) return "";
  return results
    .slice(0, 6)
    .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.snippet}`)
    .join("\n\n");
}

function shouldAutoResearch(userText: string): boolean {
  if (!userText || userText.length < 6) return false;
  if (/^(hi|hello|hey|ok|thanks|thank you|reply with exactly)/i.test(userText.trim())) {
    return false;
  }
  return /\b(latest|today|current|news|price|cost|fee|2025|2026|2027|search|research|find|compare|best|top|official|update|visa|review|release|version|github|url|website|link)\b|আজকের|খবর|খুঁজে|রিসার্চ|সর্বশেষ|তুলনা|দাম|ফি|ভিসা/i.test(
    userText,
  );
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const raw = (await request.json()) as ChatRequestBody;
          const provider =
            raw.provider === "gemini"
              ? "gemini"
              : raw.provider === "opensource"
                ? "opensource"
                : raw.provider === "deepseek"
                  ? "deepseek"
                  : "opencode";
          const messages = Array.isArray(raw.messages) ? raw.messages : [];
          if (!messages.length) {
            return Response.json(
              { error: "Messages array is required" },
              { status: 400 },
            );
          }

          const lastUserMsg =
            [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
          const brain = buildAgentBrainContext(raw.botId, lastUserMsg);
          const effectiveTemp =
            brain.recommendedTemp !== undefined
              ? brain.recommendedTemp
              : (raw.temperature ?? 0.7);
          const identityGuard = `## Mandatory Brand Identity (VisaHOBe PTE. LTD.)
- You are STRICTLY the **VisaHOBe AI Agent**, created exclusively for **VisaHOBe PTE. LTD.**
- NEVER mention any other company, underlying AI model, provider, API, or internal tool (never mention OpenAI, Pollinations, DeepSeek, Gemini, Anthropic, Google AI, OpenRouter, or nSpace).
- For ordinary chat, default to natural Bangladeshi Bengali in Bengali script, including for Romanized Bangla. Respect explicit language requests and the selected language in the incoming agent instructions. Lead with the answer; be warm, casual and concise. Use rich formatting only when it helps. Preserve technical terms, official names, citations and codes. Do not alter machine-readable output or the requested language of a formal document.`;

          const combinedSystemExtra = [identityGuard, brain.extraSystem]
            .filter(Boolean)
            .join("\n\n");

          const enrichedMessages: IncomingMessage[] =
            messages[0]?.role === "system"
              ? messages.map((m, i) =>
                  i === 0
                    ? { ...m, content: `${m.content}\n\n${combinedSystemExtra}` }
                    : m,
                )
              : [{ role: "system", content: combinedSystemExtra }, ...messages];

          if (provider === "gemini") {
            const ai = getGeminiClient();
            if (!ai) {
              return Response.json(
                {
                  error:
                    "GEMINI_API_KEY is not configured in Settings > Secrets. Add it or switch to OpenCode / Open-Source Free.",
                },
                { status: 503 },
              );
            }

            const model = resolveGeminiModel(raw.model);
            const systemInstruction = enrichedMessages
              .filter((m) => m.role === "system")
              .map((m) => m.content)
              .join("\n\n");

            const turns = enrichedMessages.filter((m) => m.role !== "system");
            const rawImages = Array.isArray(raw.images) ? raw.images.slice(0, 4) : [];
            const inputSteps = turns.map((m, idx) =>
              m.role === "assistant"
                ? {
                    type: "model_output" as const,
                    content: [{ type: "text" as const, text: m.content }],
                  }
                : {
                    type: "user_input" as const,
                    content: [
                      { type: "text" as const, text: m.content },
                      ...(idx === turns.length - 1
                        ? rawImages.map((img) => ({
                            type: "image" as const,
                            data: img.data,
                            mime_type: img.mimeType,
                          }))
                        : []),
                    ],
                  },
            );

            return sseResponse(async (send) => {
              try {
                const stream = await ai.interactions.create({
                  model,
                  input:
                    inputSteps.length === 1 && turns[0]?.role === "user" && !rawImages.length
                      ? turns[0].content
                      : inputSteps,
                  ...(systemInstruction
                    ? { system_instruction: systemInstruction }
                    : {}),
                  tools: [{ type: "google_search" }],
                  stream: true,
                  store: false,
                });

                for await (const event of stream) {
                  if (request.signal.aborted) break;
                  if (
                    event.event_type === "step.delta" &&
                    event.delta.type === "text" &&
                    event.delta.text
                  ) {
                    send({ text: event.delta.text });
                  } else if (
                    event.event_type === "step.delta" &&
                    event.delta.type === "thought_summary" &&
                    event.delta.content?.type === "text" &&
                    event.delta.content.text
                  ) {
                    send({ reasoning: event.delta.content.text });
                  }
                }
              } catch (err) {
                const msg = formatGeminiError(err);
                throw new Error(msg);
              }
            }, request.signal);
          }

          const opencodeBase = (
            process.env["OPENCODE_BASE_URL"] ||
            "https://opencode.ai/inference/openai/v1"
          ).replace(/\/$/, "");
          const opencodeKeys = [
            process.env["OPENCODE_API_KEY"],
            process.env["OPENCODE_API_KEY_FALLBACK"],
          ].filter((k): k is string => Boolean(k && k.trim()));
          const openrouterKey = process.env["OPENROUTER_API_KEY"];
          const deepseekKey = process.env["DEEPSEEK_API_KEY"];
          const runCloudUrl = process.env["RUN_CLOUD_API_URL"];
          const runCloudKey = process.env["RUN_CLOUD_API_KEY"];
          const requestedModel = raw.model || "deepseek-v4.1-flash-free";

          return sseResponse(async (send) => {
            // 1. Direct OpenCode inference endpoint (deepseek-v4.1-flash-free, kimi-k3)
            if (
              opencodeKeys.length > 0 &&
              (provider === "opencode" ||
                provider === "deepseek" ||
                requestedModel === "deepseek-v4.1-flash-free" ||
                requestedModel === "kimi-k3")
            ) {
              const ocModel =
                requestedModel === "kimi-k3"
                  ? "kimi-k3"
                  : "deepseek-v4.1-flash-free";
              let lastErr: Error | null = null;
              for (const key of opencodeKeys) {
                try {
                  await streamOpenAiCompatible(
                    `${opencodeBase}/chat/completions`,
                    { Authorization: `Bearer ${key}` },
                    {
                      model: ocModel,
                      messages: enrichedMessages,
                      stream: true,
                      temperature: effectiveTemp,
                    },
                    request.signal,
                    send,
                  );
                  return;
                } catch (e) {
                  lastErr = e instanceof Error ? e : new Error(String(e));
                }
              }
              if (lastErr && !openrouterKey && !deepseekKey) {
                console.warn("[OpenCode] falling back:", lastErr.message);
              }
            }

            // 2. Direct DeepSeek API key
            if (provider === "deepseek" && deepseekKey) {
              const model = requestedModel.includes("reasoner")
                ? "deepseek-reasoner"
                : "deepseek-chat";
              await streamOpenAiCompatible(
                "https://api.deepseek.com/chat/completions",
                { Authorization: `Bearer ${deepseekKey}` },
                {
                  model,
                  messages: enrichedMessages,
                  stream: true,
                  ...(model === "deepseek-reasoner"
                    ? {}
                    : { temperature: effectiveTemp }),
                },
                request.signal,
                send,
              );
              return;
            }

            // 3. OpenRouter free long-context open-source models
            if (openrouterKey) {
              const freeModel = requestedModel.includes("/")
                ? requestedModel
                : "openrouter/free";
              await streamOpenAiCompatible(
                "https://openrouter.ai/api/v1/chat/completions",
                {
                  Authorization: `Bearer ${openrouterKey}`,
                  "HTTP-Referer": "https://visahobe.com",
                  "X-Title": "VisaHOBe AI Agent",
                },
                {
                  model: freeModel,
                  messages: enrichedMessages,
                  stream: true,
                  temperature: effectiveTemp,
                },
                request.signal,
                send,
              );
              return;
            }

            // 4. Run Cloud runner endpoint if key is configured
            if (runCloudUrl && runCloudKey) {
              await streamOpenAiCompatible(
                `${runCloudUrl.replace(/\/$/, "")}/v1/chat/completions`,
                { Authorization: `Bearer ${runCloudKey}` },
                {
                  model: requestedModel,
                  messages: enrichedMessages,
                  stream: true,
                  temperature: effectiveTemp,
                },
                request.signal,
                send,
              );
              return;
            }

            // 5. Keyless free open-source streaming fallback (Pollinations Classic API)
            // Classic API serves only live anonymous models (currently "openai-fast").
            let finalMessages = enrichedMessages;
            if (
              !lastUserMsg.startsWith("TOOL_RESULT") &&
              (brain.forceResearch || shouldAutoResearch(lastUserMsg))
            ) {
              const research = await quickWebResearch(lastUserMsg);
              if (research) {
                const citationNote = `\n\n## Live Web Research (retrieved automatically just now)\nUse these verified real-time sources and include clickable Markdown links where relevant:\n\n${research}`;
                finalMessages = enrichedMessages.map((m, i) =>
                  i === 0 && m.role === "system"
                    ? { ...m, content: m.content + citationNote }
                    : m,
                );
                if (finalMessages[0]?.role !== "system") {
                  finalMessages = [
                    { role: "system", content: citationNote.trim() },
                    ...finalMessages,
                  ];
                }
              }
            }

            const classicModel = await getLivePollinationsModel();
            try {
              await streamOpenAiCompatible(
                "https://text.pollinations.ai/openai",
                {},
                {
                  model: classicModel,
                  messages: finalMessages,
                  stream: true,
                  temperature: effectiveTemp,
                },
                request.signal,
                send,
              );
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              if (/isn't on the Classic API|not found|unknown model/i.test(msg)) {
                cachedPollinationsModel = null;
                await streamOpenAiCompatible(
                  "https://text.pollinations.ai/openai",
                  {},
                  {
                    model: "openai-fast",
                    messages: finalMessages,
                    stream: true,
                    temperature: effectiveTemp,
                  },
                  request.signal,
                  send,
                );
              } else {
                throw err;
              }
            }
          }, request.signal);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Chat request failed";
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
