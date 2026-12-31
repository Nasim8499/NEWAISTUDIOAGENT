// @ts-nocheck
/**
 * Real-time Bangla & English voice dictation.
 * Captures the base draft cleanly at start(), merges final + interim words without duplication,
 * auto-restarts on short pauses, and preserves interim words on stop().
 */

export type VoiceState = "idle" | "listening" | "paused" | "error";

export interface Dictation {
  start: () => void;
  stop: () => void;
  toggle: () => void;
  listening: () => boolean;
}

const SR = () =>
  typeof window !== "undefined"
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : null;

export function voiceSupported() {
  return !!SR();
}

export function polish(text: string, lang: string) {
  let t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return t;
  t = t.replace(/\s+([,.;:!?।])/g, "$1");
  t = t.replace(/([,.;:!?।])(?=[^\s])/g, "$1 ");
  t = t.replace(/\s+/g, " ").trim();
  if (lang.startsWith("bn")) {
    t = t.replace(/\.\s*$/g, "।");
    if (!/[।!?]$/.test(t)) t += "।";
  } else {
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (!/[.!?]$/.test(t)) t += ".";
  }
  return t;
}

export function pickLang(pref: "bn-BD" | "en-US" | "auto") {
  if (pref === "auto") {
    const nav = (typeof navigator !== "undefined" ? navigator.language || "en-US" : "en-US").toLowerCase();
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
  let baseSnapshot = "";
  let finalText = "";
  let lastSpoken = "";
  let restarting = false;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;

  const emit = (spokenRaw: string, done: boolean) => {
    const raw = (spokenRaw ?? "").trim();
    if (!raw && done) return;
    lastSpoken = raw;
    const spoken = opts.punctuate && raw ? polish(raw, pickLang(opts.lang)) : raw;
    const joined = [baseSnapshot, spoken].filter(Boolean).join(baseSnapshot ? " " : "");
    opts.onText(joined, done);
  };

  const build = () => {
    if (!Recognition) return;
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
      const combined = [finalText, interim.trim()].filter(Boolean).join(" ");
      emit(combined, false);
    };

    r.onerror = (e: any) => {
      const code = e?.error ?? "error";
      if (code === "no-speech" || code === "aborted") return;
      if (code === "not-allowed" || code === "service-not-allowed") {
        active = false;
        opts.onState("error");
        opts.onError?.("Microphone permission blocked — allow mic access in your browser.");
        return;
      }
      if (code === "audio-capture") {
        active = false;
        opts.onState("error");
        opts.onError?.("No microphone detected — check your device mic settings.");
        return;
      }
      if (code === "network") {
        active = false;
        opts.onState("error");
        opts.onError?.("Voice recognition lost network connection. Please try again.");
        return;
      }
      if (code === "language-not-supported") {
        active = false;
        opts.onState("error");
        opts.onError?.(`Selected voice language (${pickLang(opts.lang)}) isn't supported in this browser.`);
        return;
      }
      active = false;
      opts.onState("error");
      opts.onError?.(`Voice input error: ${code}`);
    };

    r.onend = () => {
      if (!active) {
        opts.onState("idle");
        return;
      }
      if (!restarting) {
        restarting = true;
        restartTimer = setTimeout(() => {
          restartTimer = null;
          restarting = false;
          if (active) {
            try {
              build();
            } catch {
              active = false;
              opts.onState("idle");
            }
          }
        }, 200);
      }
    };

    rec = r;
    try {
      r.start();
    } catch {
      // already started
    }
  };

  const start = () => {
    if (!Recognition) {
      opts.onError?.("Voice input requires Chrome, Edge, Safari 16+ or the installed app.");
      return;
    }
    if (active) return;
    active = true;
    baseSnapshot = (opts.getBase() || "").trim();
    finalText = "";
    lastSpoken = "";
    opts.onState("listening");
    build();
  };

  const stop = () => {
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    restarting = false;
    if (!active) return;
    active = false;
    try {
      rec?.stop();
    } catch {
      // noop
    }
    rec = null;
    opts.onState("idle");
    if (lastSpoken || finalText) {
      emit(finalText || lastSpoken, true);
    }
  };

  return { start, stop, toggle: () => (active ? stop() : start()), listening: () => active };
}

export type VoiceCommand = "send" | "clear" | null;

export function parseVoiceCommand(text: string): { text: string; command: VoiceCommand } {
  const t = (text ?? "").trim();
  const send = /(পাঠিয়ে\s*দাও|পাঠাও|সেন্ড\s*করো|send\s*(it|message|now)?|submit)\s*[।.!?]?$/i;
  const clear = /(মুছে\s*ফেলো|মুছো|সব\s*মুছো|clear|delete\s*all)\s*[।.!?]?$/i;
  if (send.test(t)) return { text: t.replace(send, "").trim().replace(/[,।\s]+$/, ""), command: "send" };
  if (clear.test(t)) return { text: t.replace(clear, "").trim(), command: "clear" };
  return { text: t, command: null };
}
