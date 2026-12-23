// @ts-nocheck
/**
 * Perplexity-style dictation.
 * Speak Bangla → clean Bangla text in the chat box, with live interim words,
 * automatic punctuation and safe restart while the user keeps talking.
 */

export type VoiceState = "idle" | "listening" | "paused" | "error";

export interface Dictation {
  start: () => void;
  stop: () => void;
  toggle: () => void;
  listening: () => boolean;
}

const SR = () => (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export function voiceSupported() {
  return typeof window !== "undefined" && !!SR();
}

/** Bangla-aware tidy-up: trim, collapse spaces, add danda, keep numbers/codes intact. */
export function polish(text: string, lang: string) {
  let t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return t;
  t = t.replace(/\s+([,.;:!?।])/g, "$1");           // no space before punctuation
  t = t.replace(/([,.;:!?।])(?=[^\s])/g, "$1 ");      // one space after punctuation
  t = t.replace(/\s+/g, " ").trim();
  if (lang.startsWith("bn")) {
    t = t.replace(/\.\s*$/g, "।").replace(/\?$/g, "?");  // full stop → danda
    if (!/[।!?]$/.test(t)) t += "।";
    t = t.replace(/\bকি\b/g, "কি");                       // keep natural Bangla spelling
  } else {
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (!/[.!?]$/.test(t)) t += ".";
  }
  return t;
}

export function pickLang(pref: "bn-BD" | "en-US" | "auto") {
  if (pref === "auto") {
    const nav = (navigator.language || "en-US").toLowerCase();
    return nav.startsWith("bn") ? "bn-BD" : nav;
  }
  return pref;
}

export function createDictation(opts: {
  lang: "bn-BD" | "en-US" | "auto";
  punctuate: boolean;
  getBase: () => string;
  onText: (full: string, final: boolean) => void;
  onState: (s: VoiceState) => void;
  onError?: (msg: string) => void;
}): Dictation {
  const Recognition = SR();
  let rec: any = null;
  let active = false;
  let finalText = "";
  let restarting = false;

  const emit = (interim: string, done: boolean) => {
    const base = opts.getBase();
    const spoken = opts.punctuate ? polish(interim, pickLang(opts.lang)) : interim;
    const joined = [base.trim(), spoken.trim()].filter(Boolean).join(base.trim() ? " " : "");
    opts.onText(joined, done);
  };

  const start = () => {
    if (!Recognition) { opts.onError?.("This browser has no speech recognition — Chrome, Edge, Safari 16+ or the installed app work best"); return; }
    if (active) return;
    active = true;
    finalText = "";
    opts.onState("listening");
    build();
  };

  const build = () => {
    const lang = pickLang(opts.lang);
    const r = new Recognition();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;

    r.onresult = (e: any) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const chunk = res[0]?.transcript ?? "";
        if (res.isFinal) finalText += (finalText ? " " : "") + chunk.trim();
        else interim += chunk;
      }
      emit(finalText + (interim ? (finalText ? " " : "") + interim : ""), false);
    };
    r.onerror = (e: any) => {
      const code = e?.error ?? "error";
      if (code === "no-speech" || code === "aborted") return;
      if (code === "not-allowed" || code === "service-not-allowed") {
        active = false; opts.onState("error"); opts.onError?.("Microphone permission is blocked — allow mic access in the browser"); return;
      }
      opts.onError?.(`Voice: ${code}`);
    };
    r.onend = () => {
      if (!active) { opts.onState("idle"); return; }
      // Chrome stops after a pause: keep listening while the user holds the session
      if (!restarting) {
        restarting = true;
        setTimeout(() => { restarting = false; if (active) { try { build(); } catch { active = false; opts.onState("idle"); } } }, 220);
      }
    };
    rec = r;
    try { r.start(); } catch { /* already started */ }
  };

  const stop = () => {
    active = false;
    try { rec?.stop(); } catch { /* noop */ }
    rec = null;
    opts.onState("idle");
    emit(finalText, true);
  };

  return { start, stop, toggle: () => (active ? stop() : start()), listening: () => active };
}

export type VoiceCommand = "send" | "clear" | null;

/**
 * Voice text commands: say "…পাঠাও" to send, "মুছো" to clear.
 * The command word is stripped from the message text.
 */
export function parseVoiceCommand(text: string): { text: string; command: VoiceCommand } {
  const t = (text ?? "").trim();
  const send = /(পাঠিয়ে\s*দাও|পাঠাও|সেন্ড\s*করো|send\s*(it|message|now)?|submit)\s*[।.!?]?$/i;
  const clear = /(মুছে\s*ফেলো|মুছো|সব\s*মুছো|clear|delete\s*all)\s*[।.!?]?$/i;
  if (send.test(t)) return { text: t.replace(send, "").trim().replace(/[,।\s]+$/, ""), command: "send" };
  if (clear.test(t)) return { text: t.replace(clear, "").trim(), command: "clear" };
  return { text: t, command: null };
}
