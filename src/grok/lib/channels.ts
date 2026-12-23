// @ts-nocheck
/** One-click messaging channels: WhatsApp Cloud API, Telegram Bot API, iMessage (Shortcuts / sms link). */

export type ChannelId = "whatsapp" | "telegram" | "imessage";

export const CHANNEL_INFO: Record<ChannelId, { name: string; glyph: string; color: string; blurb: string; docs: string }> = {
  whatsapp: { name: "WhatsApp", glyph: "WA", color: "#25d366", blurb: "Cloud API — agent results land in WhatsApp", docs: "https://developers.facebook.com/docs/whatsapp/cloud-api" },
  telegram: { name: "Telegram", glyph: "TG", color: "#229ed9", blurb: "Bot token — instant, no business verification", docs: "https://core.telegram.org/bots#how-do-i-create-a-bot" },
  imessage: { name: "iMessage", glyph: "iM", color: "#34c759", blurb: "Apple Shortcuts webhook or the Messages app", docs: "https://support.apple.com/guide/shortcuts/welcome/ios" },
};

const waBase = "https://graph.facebook.com/v21.0";

async function readError(r: Response) {
  const t = await r.text().catch(() => "");
  try {
    const j = JSON.parse(t);
    return j?.error?.message || j?.description || j?.message || t;
  } catch { return t || r.statusText; }
}

/* ---------------- Telegram ---------------- */
export async function tgConnect(token: string): Promise<{ username: string; id: number }> {
  const r = await fetch(`https://api.telegram.org/bot${token.trim()}/getMe`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j?.description || "Telegram rejected the bot token");
  return { username: j.result.username, id: j.result.id };
}

export async function tgUpdates(token: string): Promise<{ chatId: string; name: string }[]> {
  const r = await fetch(`https://api.telegram.org/bot${token.trim()}/getUpdates?limit=20`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j?.description || "Could not read updates");
  const seen = new Map<string, string>();
  for (const u of j.result ?? []) {
    const c = u.message?.chat ?? u.channel_post?.chat ?? u.my_chat_member?.chat;
    if (c) seen.set(String(c.id), [c.first_name, c.last_name].filter(Boolean).join(" ") || c.title || c.username || String(c.id));
  }
  return [...seen].map(([chatId, name]) => ({ chatId, name }));
}

export async function tgSend(token: string, chatId: string, text: string) {
  const r = await fetch(`https://api.telegram.org/bot${token.trim()}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j?.description || "Telegram send failed");
  return `Sent to Telegram${j.result?.chat?.username ? " @" + j.result.chat.username : ""}`;
}

/* ---------------- WhatsApp Cloud API ---------------- */
export async function waConnect(token: string, phoneNumberId: string) {
  const r = await fetch(`${waBase}/${phoneNumberId.trim()}?fields=display_phone_number,verified_name`, {
    headers: { Authorization: `Bearer ${token.trim()}` },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || "WhatsApp rejected the token / phone number id");
  return { phone: j.display_phone_number as string, name: j.verified_name as string };
}

export async function waSend(token: string, phoneNumberId: string, to: string, text: string) {
  const r = await fetch(`${waBase}/${phoneNumberId.trim()}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: to.replace(/[^\d+]/g, ""), type: "text", text: { body: text } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || "WhatsApp send failed");
  return `Sent to WhatsApp ${to}`;
}

/* ---------------- iMessage ---------------- */
export function smsLink(to: string, text: string) {
  const body = encodeURIComponent(text);
  const apple = typeof navigator !== "undefined" && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  return `sms:${to.replace(/[^\d+]/g, "")}${apple ? "&" : "?"}body=${body}`;
}

export async function shortcutSend(url: string, text: string) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
  if (!r.ok) throw new Error((await readError(r)) || "Shortcut webhook failed");
  return "Sent through the iMessage shortcut";
}

/* ---------------- routing ---------------- */
export function channelReady(settings: any, id: ChannelId): boolean {
  const c = settings?.channels ?? {};
  if (id === "telegram") return !!(c.telegram?.token && c.telegram?.chatId);
  if (id === "whatsapp") return !!(c.whatsapp?.token && c.whatsapp?.phoneNumberId && (c.whatsapp?.to || settings?.whatsapp?.phone));
  return !!(c.imessage?.shortcutUrl || c.imessage?.handle);
}

export function connectedChannels(settings: any): ChannelId[] {
  return (Object.keys(CHANNEL_INFO) as ChannelId[]).filter((id) => channelReady(settings, id));
}

/** Send one message through the first ready channel (or the routed one). */
export async function sendAny(settings: any, text: string, to?: string): Promise<string> {
  const c = settings?.channels ?? {};
  const route = settings?.channelRoute;
  const order: ChannelId[] = route && route !== "auto" ? [route, "telegram", "whatsapp", "imessage"] : ["telegram", "whatsapp", "imessage"];
  let last = "";
  for (const id of [...new Set(order)]) {
    if (!channelReady(settings, id)) continue;
    try {
      if (id === "telegram") return await tgSend(c.telegram.token, to || c.telegram.chatId, text);
      if (id === "whatsapp") return await waSend(c.whatsapp.token, c.whatsapp.phoneNumberId, to || c.whatsapp.to || settings?.whatsapp?.phone, text);
      if (id === "imessage") {
        if (c.imessage?.shortcutUrl) return await shortcutSend(c.imessage.shortcutUrl, text);
        return `Open Messages to send: ${smsLink(c.imessage?.handle || to || "", text)}`;
      }
    } catch (e: any) { last = e?.message ?? String(e); }
  }
  throw new Error(last || "No messaging channel connected — open Profile → Channels");
}
