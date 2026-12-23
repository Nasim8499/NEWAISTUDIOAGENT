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
