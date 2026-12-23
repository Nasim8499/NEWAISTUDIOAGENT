// @ts-nocheck
import { useStore } from "./store";
const API = "https://generativelanguage.googleapis.com/v1beta";
const key = () => (useStore.getState().settings.keys.gemini || "").trim();
export const geminiReady = () => !!key();

async function gen(model: string, body: any) {
  if (!key()) throw new Error("Add your Gemini API key in Settings → AI providers first");
  const r = await fetch(`${API}/models/${model}:generateContent?key=${key()}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `${r.status} ${r.statusText}`);
  return j;
}

const b64ToBytes = (b64: string) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const bytesToB64 = (u: Uint8Array) => { let s = ""; for (const b of u) s += String.fromCharCode(b); return btoa(s); };

/** Wrap raw 16-bit PCM from Gemini TTS into a playable WAV. */
function pcmToWav(b64: string, rate = 24000) {
  const pcm = b64ToBytes(b64);
  const head = new ArrayBuffer(44), v = new DataView(head);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(head), 0); out.set(pcm, 44);
  return URL.createObjectURL(new Blob([out], { type: "audio/wav" }));
}

export async function tts({ text, voice = "Kore" }: { text: string; voice?: string }) {
  const j = await gen("gemini-2.5-flash-preview-tts", {
    contents: [{ parts: [{ text: String(text).slice(0, 4000) }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
  });
  const data = j?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData)?.inlineData?.data;
  if (!data) throw new Error("Gemini returned no audio");
  return { url: pcmToWav(data), size: Math.round((data.length * 3) / 4 / 1024) };
}

export async function transcribe({ url, base64, mime = "audio/mpeg" }: { url?: string; base64?: string; mime?: string }) {
  let data = base64, type = mime;
  if (!data && url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error("Could not fetch the audio file");
    const buf = new Uint8Array(await r.arrayBuffer());
    data = bytesToB64(buf); type = r.headers.get("content-type") || mime;
  }
  if (!data) throw new Error("Give an audio URL or an uploaded file");
  const j = await gen("gemini-2.5-flash", {
    contents: [{ parts: [
      { text: "Transcribe this audio exactly. Format each turn as [mm:ss] Speaker 1: text. Detect speakers, keep the original language, add a short summary at the end." },
      { inlineData: { mimeType: type, data } },
    ] }],
  });
  return j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("").trim() || "(no speech found)";
}

export async function image({ prompt, imageUrl }: { prompt: string; imageUrl?: string }) {
  const parts: any[] = [{ text: prompt }];
  if (imageUrl) {
    const r = await fetch(imageUrl);
    const buf = new Uint8Array(await r.arrayBuffer());
    parts.push({ inlineData: { mimeType: r.headers.get("content-type") || "image/png", data: bytesToB64(buf) } });
  }
  const j = await gen("gemini-2.5-flash-image", { contents: [{ parts }] });
  const inline = j?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData)?.inlineData;
  if (!inline) throw new Error("Gemini returned no image");
  return { url: `data:${inline.mimeType || "image/png"};base64,${inline.data}` };
}
