import { GoogleGenAI } from "@google/genai";

export const ALLOWED_GEMINI_MODELS = [
  "gemini-helium",
  "gemini-3.5-flash-lite",
] as const;

export function getGeminiClient() {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
    },
  });
}

export function resolveGeminiModel(requested?: string): string {
  if (
    requested &&
    (ALLOWED_GEMINI_MODELS as readonly string[]).includes(requested)
  ) {
    return requested;
  }
  return "gemini-helium";
}

export function formatGeminiError(err: unknown): string {
  if (err && typeof err === "object") {
    const e = err as {
      statusCode?: number;
      status?: number;
      body?: unknown;
      data$?: unknown;
      cause?: unknown;
      message?: string;
      httpMeta?: { response?: { status?: number } };
      error?: { message?: string; status?: string };
    };
    const status = e.statusCode ?? e.status ?? e.httpMeta?.response?.status;
    let rawMessage = "";

    const rawBody = e.body ?? (e.data$ ? JSON.stringify(e.data$) : undefined);
    if (typeof rawBody === "string" && rawBody.trim()) {
      try {
        const parsed = JSON.parse(rawBody) as
          | { error?: { message?: string; status?: string }; message?: string }
          | Array<{ error?: { message?: string }; message?: string }>;
        const item = Array.isArray(parsed) ? parsed[0] : parsed;
        rawMessage = item?.error?.message || item?.message || "";
      } catch {
        rawMessage = rawBody.slice(0, 300);
      }
    }

    if (!rawMessage && e.error?.message) {
      rawMessage = e.error.message;
    }

    if (!rawMessage && e.cause && e.cause !== err) {
      const nested = formatGeminiError(e.cause);
      if (nested && nested !== "Gemini request failed") {
        return status && !nested.includes(String(status))
          ? `Gemini API (${status}): ${nested}`
          : nested;
      }
    }

    if (!rawMessage && e.message) {
      rawMessage = e.message.replace(/\{"httpMeta":[\s\S]*$/, "").trim();
    }

    if (rawMessage) {
      if (/api key not valid|API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage)) {
        return `${status ? `Gemini API (${status}): ` : ""}${rawMessage} Check GEMINI_API_KEY in Settings > Secrets.`;
      }
      return status ? `Gemini API (${status}): ${rawMessage}` : rawMessage;
    }
  }
  return err instanceof Error ? err.message : "Gemini request failed";
}
