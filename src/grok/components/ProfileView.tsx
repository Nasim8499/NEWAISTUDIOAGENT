// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, ExternalLink, KeyRound, Loader2, MessageCircle, Mic, Plug, RefreshCw, Send, ShieldCheck, Smartphone, Sparkles, Trash2, X, CheckCircle2, XCircle, User } from "lucide-react";
import { useStore, useRuntime, PROVIDERS, type Provider } from "../lib/store";
import { CONNECTORS, connValues, connReady, type Connector } from "../lib/connectors";
import { SKILLS } from "../lib/skills";
import { discoverModels } from "../lib/providers";
import { createDictation, pickLang, voiceSupported } from "../lib/voice";
import GitHubPanel, { GitHubCard, useGitHub } from "./GitHubPanel";
import PluginsView from "./PluginsView";
import ChannelsView from "./ChannelsView";
import { CHANNEL_INFO, channelReady } from "../lib/channels";
import { LargeTitle, Group, Row, Toggle, Sheet, Field, inputCls, Segmented, Pill } from "./ui";
import { cn } from "../utils/cn";

const GROUPS = ["Developer", "AI models", "Research", "Messaging", "Data", "Payments", "Automation"] as const;

function ConnectorSheet({ c, open, onClose }: { c: Connector | null; open: boolean; onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const toast = useRuntime((s) => s.showToast);
  const [v, setV] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [msg, setMsg] = useState("");

  useEffect(() => { if (open && c) { setV(connValues(settings, c.id)); setState("idle"); setMsg(""); } }, [open, c?.id]);

  if (!c) return null;

  const save = () => {
    setSettings((s) => {
      const connectors = { ...s.connectors, [c.id]: v };
      const next: any = { ...s, connectors };
      if (["gemini", "openai", "xai", "deepseek", "mistral"].includes(c.id)) next.keys = { ...s.keys, [c.id]: v.key ?? "" };
      if (c.id === "exa") next.research = { ...s.research, exaKey: v.key ?? "" };
      if (c.id === "base44") { next.keys = { ...s.keys, base44: v.key ?? "" }; next.base44 = { agentId: v.agentId ?? "", baseUrl: v.baseUrl || "https://app.base44.com" }; }
      if (c.id === "whatsapp") next.whatsapp = { ...s.whatsapp, token: v.token ?? "", phoneNumberId: v.phoneId ?? "", phone: v.to || s.whatsapp.phone, connected: !!(v.token && v.phoneId) };
      if (c.id === "playwright") next.server = { ...s.server, url: v.url || s.server.url };
      return next;
    });
  };

  const test = async () => {
    save();
    if (!c.test) { setState("ok"); setMsg("Saved"); return; }
    setState("testing"); setMsg("");
    try { const out = await c.test(v); setState("ok"); setMsg(out); toast(`${c.name} works`); }
    catch (e: any) {
      const m = String(e?.message ?? e);
      setState("fail");
      setMsg(/Failed to fetch|NetworkError|load failed/i.test(m) ? "Blocked by the browser (CORS). Enable the local server proxy in Settings, or use a token-based connector." : m.slice(0, 160));
    }
  };

  const clear = () => {
    setSettings((s) => {
      const connectors = { ...s.connectors }; delete connectors[c.id];
      const next: any = { ...s, connectors };
      if (["gemini", "openai", "xai", "deepseek", "mistral"].includes(c.id)) next.keys = { ...s.keys, [c.id]: "" };
      if (c.id === "exa") next.research = { ...s.research, exaKey: "" };
      if (c.id === "base44") { next.keys = { ...s.keys, base44: "" }; next.base44 = { agentId: "", baseUrl: "https://app.base44.com" }; }
      return next;
    });
    setV({}); setState("idle"); setMsg("");
    toast(`${c.name} disconnected`);
  };

  return (
    <Sheet open={open} onClose={onClose} title={c.name}>
      <div className="px-4 pb-10">
        <div className="mb-4 flex flex-col items-center pt-1 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-[18px] text-[17px] font-black text-white shadow-lg" style={{ background: c.color }}>{c.glyph}</span>
          <div className="mt-3 max-w-sm text-[14px] text-label2">{c.blurb}</div>
        </div>
        <Group header={`${c.name} credentials`} footer={c.fields.map((f) => f.hint).filter(Boolean).join(" · ") || "Stored only on this device."}>
          {c.fields.map((f) => (
            <Field key={f.key} label={f.label}>
              <input
                type={f.secret ? "password" : "text"} value={v[f.key] ?? ""} placeholder={f.placeholder}
                autoComplete="off" spellCheck={false}
                onChange={(e) => { setState("idle"); setV((x) => ({ ...x, [f.key]: e.target.value })); }}
                className={cn(inputCls, "font-mono text-[14px]")}
              />
            </Field>
          ))}
        </Group>
        {msg && (
          <div className={cn("mb-4 flex items-start gap-1.5 rounded-[12px] p-3 text-[13px]", state === "ok" ? "bg-[#34c759]/12 text-[#248a3d]" : "bg-[#ff3b30]/10 text-[#ff3b30]")}>
            {state === "ok" ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <XCircle size={14} className="mt-0.5 shrink-0" />}
            <span className="break-words">{msg}</span>
          </div>
        )}
        <div className="flex gap-2">
          <button onClick={test} disabled={state === "testing"} className="press flex flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#007aff] py-3.5 text-[16px] font-semibold text-white disabled:opacity-50">
            {state === "testing" ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}{state === "testing" ? "Testing…" : "Save & test"}
          </button>
          {connReady(settings, c.id) && <button onClick={clear} className="press rounded-[14px] bg-fill px-4 text-[#ff3b30]"><Trash2 size={17} /></button>}
        </div>
        <a href={c.docs} target="_blank" rel="noreferrer" className="press mt-2 flex items-center justify-center gap-1.5 rounded-[14px] bg-grouped py-3 text-[14.5px] font-semibold text-[#007aff]"><ExternalLink size={15} />Get credentials</a>
      </div>
    </Sheet>
  );
}

export default function ProfileView({ onOpenSettings }: { onOpenSettings: () => void }) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const bots = useStore((s) => s.bots);
  const toast = useRuntime((s) => s.showToast);
  const { github } = useGitHub();

  const [ghOpen, setGhOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(() => {
    try { return new URLSearchParams(location.search).get("panel") === "plugins"; } catch { return false; }
  });
  const [conn, setConn] = useState<Connector | null>(null);
  const [refreshing, setRefreshing] = useState<Provider | null>(null);
  const [testText, setTestText] = useState("");
  const [listening, setListening] = useState(false);
  const dict = useRef<any>(null);

  const installed = typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone);
  const readyCount = CONNECTORS.filter((c) => connReady(settings, c.id)).length;
  const keyCount = (Object.keys(PROVIDERS) as Provider[]).filter((p) => settings.keys[p]).length;

  useEffect(() => () => dict.current?.stop?.(), []);

  const testVoice = () => {
    if (listening) { dict.current?.stop?.(); setListening(false); return; }
    if (!voiceSupported()) { toast("Voice input needs Chrome, Edge, Safari 16+ or the installed app"); return; }
    setTestText("");
    dict.current = createDictation({
      lang: settings.voice.lang, punctuate: settings.voice.punctuate,
      getBase: () => "",
      onText: (t) => setTestText(t),
      onState: (s) => setListening(s === "listening"),
      onError: (m) => toast(m),
    });
    dict.current.start();
  };

  const refreshModels = async (p: Provider) => {
    setRefreshing(p);
    try {
      const list = await discoverModels(p, settings.keys[p], settings.server.useProxy ? settings.server.url : null, settings.base44.baseUrl);
      if (!list.length) throw new Error("No models returned");
      setSettings((s) => ({ ...s, models: { ...s.models, [p]: list } }));
      toast(`${list.length} ${PROVIDERS[p].label} models found`);
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 110)); }
    setRefreshing(null);
  };

  const providers = Object.keys(PROVIDERS) as Provider[];
  const grouped = useMemo(() => GROUPS.map((g) => ({ g, list: CONNECTORS.filter((c) => c.group === g) })).filter((x) => x.list.length), []);

  return (
    <div className="h-full overflow-y-auto pb-12">
      <LargeTitle title="Profile" sub="Your account, connectors, models and voice." />

      {/* identity */}
      <div className="mx-4 mb-6 md:mx-7">
        <div className="lg-panel rounded-[20px] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#5e5ce6] to-[#bf5af2] text-[20px] font-bold text-white shadow-lg">{(settings.userName || "U").slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <input value={settings.userName} onChange={(e) => setSettings((s) => ({ ...s, userName: e.target.value }))} className="w-full bg-transparent text-[19px] font-bold tracking-tight outline-none" />
              <div className="truncate text-[13px] text-label2">nSpace Visa Agency · {bots.length} agents · {keyCount}/{providers.length} AI keys</div>
            </div>
            <Pill color={installed ? "#34c759" : "#ff9500"}>{installed ? "App" : "Web"}</Pill>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[["Connectors", `${readyCount}/${CONNECTORS.length}`], ["Models", `${Object.values(settings.models).flat().length || providers.length}`], ["Repo", github.repo ? github.repo.split("/")[1] : "—"]].map(([l, val]) => (
              <div key={l} className="rounded-[14px] bg-fill px-3 py-2">
                <div className="truncate text-[15px] font-semibold">{val}</div>
                <div className="text-[11.5px] text-label2">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <GitHubCard onOpen={() => setGhOpen(true)} />

      <Group header="Plugins, MCP & cloud" footer="Click-to-copy MCP bridge, any MCP server, Cloudflare Workers and app install.">
        <Row icon={<Plug size={17} />} iconBg="#5e5ce6" title="Plugins & MCP bridge" subtitle="Click-to-copy config for any AI" onClick={() => setToolsOpen(true)} chevron />
        <Row icon={<ShieldCheck size={17} />} iconBg="#f38020" title="Cloudflare Workers" subtitle={settings.cloudflare?.workerUrl || "Deploy the cloud bridge"} onClick={() => setToolsOpen(true)} chevron />
        <Row icon={<Smartphone size={17} />} iconBg="#007aff" title="Install app" subtitle="Add nSpace to your home screen" onClick={() => setToolsOpen(true)} chevron />
      </Group>

      <Group header="Messaging channels" footer="One tap to connect. Agent results, PDFs and visa updates can be delivered to any connected channel.">
        {(["telegram", "whatsapp", "imessage"] as const).map((id) => {
          const info = CHANNEL_INFO[id];
          const I = id === "telegram" ? Send : id === "whatsapp" ? MessageCircle : Smartphone;
          const on = channelReady(settings, id);
          return <Row key={id} icon={<I size={17} />} iconBg={info.color} title={info.name} subtitle={on ? "Connected · tap to manage" : info.blurb} right={<span className={on ? "text-[13px] font-semibold text-[#34c759]" : "text-[13px] text-label2"}>{on ? "On" : "Connect"}</span>} onClick={() => setChannelsOpen(true)} chevron />;
        })}
      </Group>

      <Group header="Base44 Superagent" footer="Your own Base44 agent as a provider. Paste the API key and agent id, then choose it in any bot.">
        <Row icon={<Sparkles size={17} />} iconBg="#5e5ce6" title="Superagent key & agent id" subtitle={settings.keys?.base44 ? `Key saved · ${settings.base44?.agentId || "add agent id"}` : "Not connected yet"} right={<span className={settings.keys?.base44 ? "text-[13px] font-semibold text-[#34c759]" : "text-[13px] text-label2"}>{settings.keys?.base44 ? "On" : "Set up"}</span>} onClick={openB44} chevron />
      </Group>


      {/* connectors */}
      <div className="mb-2 flex items-center px-4 md:px-7">
        <span className="flex-1 text-[13px] uppercase tracking-[-0.01em] text-label2">Connectors · {readyCount} connected</span>
        <Plug size={14} className="text-label3" />
      </div>
      <div className="mb-7 space-y-5 px-4 md:px-7">
        {grouped.map(({ g, list }) => (
          <div key={g}>
            <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-label3">{g}</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {list.map((c) => {
                const ready = connReady(settings, c.id);
                return (
                  <button key={c.id} onClick={() => setConn(c)} className="press lg-panel relative flex items-center gap-2.5 rounded-[16px] p-3 text-left hover:-translate-y-0.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-[11px] font-black text-white" style={{ background: c.color }}>{c.glyph}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold">{c.name}</div>
                      <div className="truncate text-[11.5px] text-label2">{ready ? "Connected" : "Not connected"}</div>
                    </div>
                    <span className={cn("absolute top-2 right-2 h-2 w-2 rounded-full", ready ? "bg-[#34c759] shadow-[0_0_6px_#34c759]" : "bg-label3/40")} />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* models */}
      <div className="px-4 md:px-7">
      <Group header="Skills · on your existing agents" footer="Every skill is a working tool. Turn one on to give it to all agents, or edit a single agent to scope it.">
        {SKILLS.map((k) => {
          const holders = bots.filter((b) => k.tool && (b.tools ?? []).includes(k.tool as any));
          const all = holders.length === bots.length && bots.length > 0;
          return (
            <Row key={k.id} icon={<span className="text-[11px] font-bold text-white">{k.glyph}</span>} iconBg={k.color}
              title={k.name} subtitle={`${k.group} · ${holders.length}/${bots.length} agents${k.needsGemini ? " · needs Gemini key" : ""}`}
              right={<Toggle on={all} onChange={(v) => { bots.forEach((b) => { const set = new Set<string>(b.tools ?? []); if (v) set.add(k.tool as string); else set.delete(k.tool as string); updateBot(b.id, { tools: Array.from(set) as any }); }); }} />} />
          );
        })}
        <Row icon={<Sparkles size={17} />} iconBg="#5e5ce6" title="Generated artifacts" subtitle={`${(settings.artifacts ?? []).length} webpages, decks, apps and images`} onClick={() => setToolsOpen(true)} chevron />
      </Group>

        <Group header="AI models" footer="Refresh asks each provider which models your key can reach, so every new version shows up automatically.">
          {providers.map((p) => {
            const extra = settings.models[p] ?? [];
            const total = new Set([...extra, ...PROVIDERS[p].models]).size;
            return (
              <div key={p} className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] text-[12px] font-bold text-white" style={{ background: PROVIDERS[p].color }}>{PROVIDERS[p].label[0]}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15.5px]">{PROVIDERS[p].label}</div>
                  <div className="truncate text-[12.5px] text-label2">{settings.keys[p] ? `${total} models available` : "No key yet"}</div>
                </div>
                <button disabled={!settings.keys[p] || refreshing === p} onClick={() => refreshModels(p)} className="press rounded-full bg-grouped px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff] disabled:opacity-40">
                  {refreshing === p ? <Loader2 size={13} className="animate-spin" /> : <span className="flex items-center gap-1"><RefreshCw size={12} />Models</span>}
                </button>
              </div>
            );
          })}
        </Group>

        <Group header="Voice input" footer="Tap the mic in the chat box, speak Bangla, and the words are written in clean Bangla — like Perplexity.">
          <div className="px-4 py-3">
            <div className="mb-2 text-[15px]">Dictation language</div>
            <Segmented value={settings.voice.lang} onChange={(v) => setSettings((s) => ({ ...s, voice: { ...s.voice, lang: v } }))} options={[{ value: "bn-BD", label: "বাংলা" }, { value: "en-US", label: "English" }, { value: "auto", label: "Auto" }]} />
          </div>
          <Row title="Voice commands" subtitle="“…পাঠাও” sends · “মুছো” clears · also send it / clear" />
          <Row title="Automatic punctuation" subtitle="Adds । and commas while you speak" right={<Toggle on={settings.voice.punctuate} onChange={(v) => setSettings((s) => ({ ...s, voice: { ...s.voice, punctuate: v } }))} />} />
          <Row icon={<Mic size={17} />} iconBg={listening ? "#ff3b30" : "#34c759"} title={listening ? "Listening…" : "Test the microphone"} subtitle={voiceSupported() ? `Recogniser: ${pickLang(settings.voice.lang)}` : "Not supported in this browser"} onClick={testVoice} chevron />
          {testText && <div className="px-4 pb-3"><div className="rounded-[12px] bg-fill p-3 text-[14.5px] leading-relaxed">{testText}</div></div>}
        </Group>

        <Group header="App">
          <Row icon={<Smartphone size={17} />} iconBg="#007aff" title={installed ? "Installed as an app" : "Install nSpace"} subtitle={installed ? "Full-screen PWA · iOS 26 liquid glass" : "Add to Home Screen for the full-screen app"} onClick={() => { if (!installed) toast(/iphone|ipad/i.test(navigator.userAgent) ? "Share → Add to Home Screen" : "Browser menu → Install app"); }} chevron={!installed} />
          <Row icon={<ShieldCheck size={17} />} iconBg="#34c759" title="Approvals & notifications" subtitle="Sensitive actions, background alerts" onClick={onOpenSettings} chevron />
          <Row icon={<KeyRound size={17} />} iconBg="#8e8e93" title="API keys & server" subtitle="All providers in one place" onClick={onOpenSettings} chevron />
        </Group>

        <div className="flex items-center justify-center gap-1.5 pb-4 text-[12px] text-label3"><Sparkles size={11} />nSpace · liquid glass · PWA · v2.1</div>
      </div>

      <Sheet open={channelsOpen} onClose={() => setChannelsOpen(false)} title="Channels" size="md">
        <ChannelsView />
      </Sheet>

      <Sheet open={b44Open} onClose={() => setB44Open(false)} title="Base44 Superagent" size="md">
        <div className="overflow-y-auto px-4 pb-8">
          <div className="mt-1 mb-4 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-[13px] bg-[#5e5ce6] text-white"><Sparkles size={20} /></span>
            <div className="min-w-0 flex-1"><div className="text-[16px] font-semibold">Superagent</div><div className="text-[12.5px] text-label2">Base44 agent API · key stays on this device</div></div>
          </div>
          <Group footer="Base44 → agent → Developer/API docs shows both the API key and the agent id.">
            <Field label="API key"><input value={b44.key} onChange={(e) => setB44({ ...b44, key: e.target.value.trim() })} placeholder="b44_…" className={inputCls} /></Field>
            <Field label="Agent id"><input value={b44.agentId} onChange={(e) => setB44({ ...b44, agentId: e.target.value.trim() })} placeholder="6aff2912…" className={inputCls} /></Field>
            <Field label="Base URL"><input value={b44.baseUrl} onChange={(e) => setB44({ ...b44, baseUrl: e.target.value.trim() })} placeholder="https://app.base44.com" className={inputCls} /></Field>
          </Group>
          {b44Note && <div className="mt-3 rounded-[12px] bg-fill px-3 py-2 text-[12.5px] leading-snug text-label2">{b44Note}</div>}
          <div className="mt-4 flex gap-2">
            <button onClick={saveB44} className="press flex h-10 items-center gap-1.5 rounded-full bg-[#007aff] px-4 text-[14px] font-semibold text-white"><Check size={15} strokeWidth={3} />Save</button>
            <button onClick={testB44} disabled={b44Busy} className="press flex h-10 items-center gap-1.5 rounded-full bg-fill px-4 text-[14px] font-semibold text-label disabled:opacity-50">{b44Busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}Test connection</button>
          </div>
        </div>
      </Sheet>

      <Sheet open={toolsOpen} onClose={() => setToolsOpen(false)} title="Plugins, MCP & Cloud" size="full">
        <PluginsView />
      </Sheet>
      <ConnectorSheet c={conn} open={!!conn} onClose={() => setConn(null)} />
      <GitHubPanel open={ghOpen} onClose={() => setGhOpen(false)} />
    </div>
  );
}
