// @ts-nocheck
import { useState } from "react";
import { Check, ExternalLink, Loader2, MessageCircle, Send, Smartphone } from "lucide-react";
import { useStore, useRuntime } from "../lib/store";
import { CHANNEL_INFO, channelReady, tgConnect, tgSend, tgUpdates, waConnect, waSend, shortcutSend, smsLink, type ChannelId } from "../lib/channels";
import { Group, Row, Field, Sheet, Segmented, inputCls, Pill } from "./ui";

const ICON: Record<ChannelId, any> = { whatsapp: MessageCircle, telegram: Send, imessage: Smartphone };

export default function ChannelsView() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const showToast = useRuntime((s) => s.showToast);
  const [open, setOpen] = useState<ChannelId | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<any>({});
  const [chats, setChats] = useState<{ chatId: string; name: string }[]>([]);

  const save = (id: ChannelId, patch: any) =>
    setSettings((s) => ({ ...s, channels: { ...s.channels, [id]: { ...(s.channels?.[id] ?? {}), ...patch } } }));

  const edit = (id: ChannelId) => { setDraft({ ...(settings.channels?.[id] ?? {}) }); setChats([]); setNote((n) => ({ ...n, [id]: "" })); setOpen(id); };

  const connect = async (id: ChannelId) => {
    setBusy(id);
    setNote((n) => ({ ...n, [id]: "" }));
    try {
      if (id === "telegram") {
        const me = await tgConnect(draft.token ?? "");
        save(id, { ...draft, username: me.username, connected: true });
        setNote((n) => ({ ...n, [id]: `✓ @${me.username} connected` }));
      } else if (id === "whatsapp") {
        const info = await waConnect(draft.token ?? "", draft.phoneNumberId ?? "");
        save(id, { ...draft, name: info.name, display: info.phone, connected: true });
        setSettings((s) => ({ ...s, whatsapp: { ...s.whatsapp, token: draft.token ?? "", phoneNumberId: draft.phoneNumberId ?? "", connected: true } }));
        setNote((n) => ({ ...n, [id]: `✓ ${info.name} · ${info.phone}` }));
      } else {
        save(id, { ...draft, connected: true });
        setNote((n) => ({ ...n, [id]: draft.shortcutUrl ? "✓ Shortcut webhook saved" : "✓ Handle saved — Messages will open prefilled" }));
      }
    } catch (e: any) {
      setNote((n) => ({ ...n, [id]: `✕ ${String(e?.message ?? e).slice(0, 150)}` }));
    } finally { setBusy(""); }
  };

  const findChats = async () => {
    setBusy("chats");
    try {
      const list = await tgUpdates(draft.token ?? "");
      setChats(list);
      if (!list.length) setNote((n) => ({ ...n, telegram: "No chats yet — send /start to your bot in Telegram, then retry." }));
    } catch (e: any) { setNote((n) => ({ ...n, telegram: `✕ ${String(e?.message ?? e).slice(0, 150)}` })); }
    finally { setBusy(""); }
  };

  const test = async (id: ChannelId) => {
    setBusy(id);
    setNote((n) => ({ ...n, [id]: "" }));
    const c = settings.channels?.[id] ?? {};
    const text = "nSpace connected ✓ This channel now receives agent results.";
    try {
      let r = "";
      if (id === "telegram") r = await tgSend(c.token, c.chatId, text);
      else if (id === "whatsapp") r = await waSend(c.token, c.phoneNumberId, c.to || settings.whatsapp?.phone, text);
      else if (c.shortcutUrl) r = await shortcutSend(c.shortcutUrl, text);
      else { window.location.href = smsLink(c.handle || "", text); r = "Messages opened with the test text"; }
      setNote((n) => ({ ...n, [id]: `✓ ${r}` }));
    } catch (e: any) { setNote((n) => ({ ...n, [id]: `✕ ${String(e?.message ?? e).slice(0, 150)}` })); }
    finally { setBusy(""); }
  };

  const c = open ? CHANNEL_INFO[open] : null;

  return (
    <div className="px-4 pb-6 md:px-6">
      <Group header="Messaging channels" footer="One tap to connect. Results, PDFs and visa updates can be delivered to any connected channel.">
        {(Object.keys(CHANNEL_INFO) as ChannelId[]).map((id) => {
          const info = CHANNEL_INFO[id]; const I = ICON[id]; const on = channelReady(settings, id);
          return (
            <Row key={id} icon={<I size={17} />} iconBg={info.color} title={info.name} subtitle={on ? "Connected · tap to manage" : info.blurb}
              right={<span className={on ? "text-[13px] font-semibold text-[#34c759]" : "text-[13px] text-label2"}>{on ? "On" : "Off"}</span>}
              onClick={() => edit(id)} chevron />
          );
        })}
      </Group>

      <Group header="Deliver agent results to" footer="Auto picks the first connected channel. Telegram is the fastest to set up.">
        <div className="p-3">
          <Segmented value={settings.channelRoute ?? "auto"} onChange={(v) => setSettings((s) => ({ ...s, channelRoute: v }))}
            options={[{ value: "auto", label: "Auto" }, { value: "telegram", label: "Telegram" }, { value: "whatsapp", label: "WhatsApp" }, { value: "imessage", label: "iMessage" }]} />
        </div>
      </Group>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={c?.name} size="md">
        {c && open && (
          <div className="overflow-y-auto px-4 pb-8">
            <div className="mt-2 mb-4 flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[13px] text-[13px] font-bold text-white" style={{ background: c.color }}>{c.glyph}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold">{c.name}</div>
                <div className="text-[12.5px] text-label2">{c.blurb}</div>
              </div>
              <Pill color={channelReady(settings, open) ? "#34c759" : "#8e8e93"}>{channelReady(settings, open) ? "Connected" : "Not set"}</Pill>
            </div>

            {open === "telegram" && (
              <Group footer="Create a bot with @BotFather, paste the token, then tap Find my chat id.">
                <Field label="Bot token"><input value={draft.token ?? ""} onChange={(e) => setDraft({ ...draft, token: e.target.value.trim() })} placeholder="123456789:AAH…" className={inputCls} /></Field>
                <Field label="Chat id"><input value={draft.chatId ?? ""} onChange={(e) => setDraft({ ...draft, chatId: e.target.value.trim() })} placeholder="e.g. 987654321" className={inputCls} /></Field>
                {chats.length > 0 && (
                  <div className="px-3 py-2">
                    {chats.map((ch) => (
                      <button key={ch.chatId} onClick={() => setDraft({ ...draft, chatId: ch.chatId })} className="press mb-1.5 flex w-full items-center gap-2 rounded-[12px] bg-fill px-3 py-2 text-left text-[13.5px]">
                        <Check size={13} className={draft.chatId === ch.chatId ? "text-[#34c759]" : "opacity-0"} />{ch.name} · {ch.chatId}
                      </button>
                    ))}
                  </div>
                )}
              </Group>
            )}

            {open === "whatsapp" && (
              <Group footer="WhatsApp Cloud API needs a Meta app with a test number. Keep 24h window or use templates.">
                <Field label="Access token"><input value={draft.token ?? ""} onChange={(e) => setDraft({ ...draft, token: e.target.value.trim() })} placeholder="EAAG…" className={inputCls} /></Field>
                <Field label="Phone number id"><input value={draft.phoneNumberId ?? ""} onChange={(e) => setDraft({ ...draft, phoneNumberId: e.target.value.trim() })} placeholder="1234567890" className={inputCls} /></Field>
                <Field label="Send to (your number)"><input value={draft.to ?? ""} onChange={(e) => setDraft({ ...draft, to: e.target.value.trim() })} placeholder="8801XXXXXXXXX" className={inputCls} /></Field>
              </Group>
            )}

            {open === "imessage" && (
              <Group footer="iMessage has no public API: use an Apple Shortcut with a webhook, or let the Messages app open prefilled.">
                <Field label="Phone or Apple ID"><input value={draft.handle ?? ""} onChange={(e) => setDraft({ ...draft, handle: e.target.value.trim() })} placeholder="+8801XXXXXXXXX" className={inputCls} /></Field>
                <Field label="Shortcut webhook URL"><input value={draft.shortcutUrl ?? ""} onChange={(e) => setDraft({ ...draft, shortcutUrl: e.target.value.trim() })} placeholder="https://… (Shortcuts → Share as webhook)" className={inputCls} /></Field>
              </Group>
            )}

            {note[open] && <div className="mt-3 rounded-[12px] bg-fill px-3 py-2 text-[12.5px] leading-snug text-label2">{note[open]}</div>}

            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => connect(open)} disabled={busy === open} className="press flex h-10 items-center gap-1.5 rounded-full bg-[#007aff] px-4 text-[14px] font-semibold text-white disabled:opacity-50">
                {busy === open ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} strokeWidth={3} />}{channelReady(settings, open) ? "Save" : "Connect"}
              </button>
              {open === "telegram" && (
                <button onClick={findChats} disabled={busy === "chats"} className="press flex h-10 items-center gap-1.5 rounded-full bg-fill px-4 text-[14px] font-semibold text-label">
                  {busy === "chats" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}Find my chat id
                </button>
              )}
              <button onClick={() => test(open)} disabled={!channelReady(settings, open) || busy === open} className="press flex h-10 items-center gap-1.5 rounded-full bg-fill px-4 text-[14px] font-semibold text-label disabled:opacity-40">
                <MessageCircle size={14} />Send test
              </button>
              <a href={c.docs} target="_blank" rel="noreferrer" className="press flex h-10 items-center gap-1.5 rounded-full bg-fill px-4 text-[14px] font-semibold text-[#007aff]">
                <ExternalLink size={14} />Docs
              </a>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
