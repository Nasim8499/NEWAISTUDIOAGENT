// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, ExternalLink, Globe, KeyRound, Loader2, Plug, Plus, RefreshCw, Server, ShieldCheck, Smartphone, Sparkles, Terminal, Trash2 } from "lucide-react";
import { useStore, useRuntime } from "../lib/store";
import { checkServer } from "../lib/agent";
import { newPlugin, testPlugin, mcpBridge, type Plugin } from "../lib/plugins";
import { cfDeployBridge, cfHealth, cfVerify } from "../lib/cloudflare";
import { cloudCfg, cloudReady, testCloud } from "../lib/cloudbrowser";
import { Group, Row, Field, Toggle, Sheet, inputCls, Pill } from "./ui";
import { cn } from "../utils/cn";

const Chip = ({ ok, label }: { ok: boolean; label: string }) => (
  <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold", ok ? "bg-[#34c759]/15 text-[#248a3d]" : "bg-fill2 text-label2")}>
    <span className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-[#34c759]" : "bg-label3")} />{label}
  </span>
);

export default function PluginsView() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const showToast = useRuntime((s) => s.showToast);

  const plugins: Plugin[] = settings.plugins ?? [];
  const cf = settings.cloudflare ?? {};
  const bridge = useMemo(() => mcpBridge(settings), [settings.mcp?.token, settings.cloudflare?.workerUrl]);

  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState<Plugin>(() => newPlugin());
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [cfNote, setCfNote] = useState("");
  const [localOn, setLocalOn] = useState(false);
  const [cloudOn, setCloudOn] = useState(false);
  const [installEvt, setInstallEvt] = useState<any>(null);

  useEffect(() => { checkServer().then(setLocalOn); }, []);
  useEffect(() => { cfHealth(cf.workerUrl).then(setCloudOn); }, [cf.workerUrl]);
  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); showToast(`${label} copied`); }
    catch { showToast("Copy blocked — long-press to select"); }
  };

  const savePlugins = (list: Plugin[]) => setSettings((s) => ({ ...s, plugins: list }));

  const runTest = async (p: Plugin) => {
    setBusy(p.id);
    try { const r = await testPlugin(p); setNotes((n) => ({ ...n, [p.id]: `✓ ${r}` })); }
    catch (e: any) { setNotes((n) => ({ ...n, [p.id]: `✕ ${String(e?.message ?? e).slice(0, 140)}` })); }
    finally { setBusy(null); }
  };

  const deploy = async () => {
    setBusy("cf");
    setCfNote("");
    try {
      const secret = settings.mcp?.token || "";
      const { url, name } = await cfDeployBridge(cf, secret, secret, { gemini: settings.keys.gemini, exa: settings.research.exaKey });
      setSettings((s) => ({ ...s, cloudflare: { ...s.cloudflare, workerName: name, workerUrl: url } }));
      setCfNote(url ? `✓ Deployed to ${url}` : "✓ Deployed — enable workers.dev for a public URL");
      if (url) cfHealth(url).then(setCloudOn);
    } catch (e: any) { setCfNote(`✕ ${String(e?.message ?? e).slice(0, 160)}`); }
    finally { setBusy(null); }
  };

  const verifyCf = async () => {
    setBusy("verify");
    setCfNote("");
    try { const r = await cfVerify(cf); setCfNote(`✓ Token valid · ${r?.status ?? "active"}`); }
    catch (e: any) { setCfNote(`✕ ${String(e?.message ?? e).slice(0, 160)}`); }
    finally { setBusy(null); }
  };

  return (
    <div className="px-4 pb-10 pt-1 md:px-7">
      <div className="mb-4 flex flex-wrap gap-2">
        <Chip ok={localOn} label={localOn ? "Local server online" : "Local server offline"} />
        <Chip ok={cloudOn} label={cloudOn ? "Cloud bridge online" : "Cloud bridge idle"} />
        <Chip ok={!!settings.research?.exaKey} label="Exa AI" />
      </div>

      <Group header="MCP bridge · click to copy" footer="Paste this into ChatGPT, Gemini, Claude or any MCP client to give it access. A Cloudflare Worker makes the endpoint public; without one it points at this origin.">
        <Row icon={<Plug size={16} />} iconBg="#5e5ce6" title="Endpoint" subtitle={bridge.endpoint} right={<button onClick={() => copy(bridge.endpoint, "Endpoint")} className="press rounded-full bg-fill px-3 py-1.5 text-[13px] font-semibold text-[#007aff]">Copy</button>} />
        <Row icon={<KeyRound size={16} />} iconBg="#ff9500" title="Access token" subtitle={bridge.token ? `${bridge.token.slice(0, 6)}••••${bridge.token.slice(-4)}` : "No token yet"}
          right={<div className="flex gap-1.5">
            <button onClick={() => { const t = crypto.randomUUID().replace(/-/g, ""); setSettings((s) => ({ ...s, mcp: { ...s.mcp, token: t } })); copy(t, "Token"); }} className="press rounded-full bg-fill px-3 py-1.5 text-[13px] font-semibold text-[#007aff]">New</button>
            <button onClick={() => copy(bridge.token, "Token")} className="press rounded-full bg-fill px-3 py-1.5 text-[13px] font-semibold text-[#007aff]">Copy</button>
          </div>} />
        <Row icon={<Copy size={16} />} iconBg="#007aff" title="Copy MCP config" subtitle="mcpServers JSON for any client" onClick={() => copy(bridge.config, "MCP config")} chevron />
        <Row icon={<Sparkles size={16} />} iconBg="#1a73e8" title="Copy for Gemini" subtitle="One tap: paste into Gemini and it can call my tools" onClick={() => copy(bridge.gemini, "Gemini block")} chevron />
        <Row icon={<Terminal size={16} />} iconBg="#34c759" title="Copy paste block" subtitle="Plain instructions for any AI chat" onClick={() => copy(bridge.paste, "Paste block")} chevron />
      </Group>

      <Group header={`Plugins · ${plugins.length}`} footer="Any MCP server or HTTPS endpoint. Saved on this device; Test does a real handshake.">
        {plugins.length === 0 && <Row title="No plugins yet" subtitle="Add an MCP server or an HTTP endpoint" />}
        {plugins.map((p) => (
          <div key={p.id} className="px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] text-[12px] font-bold text-white" style={{ background: p.kind === "mcp" ? "#5e5ce6" : "#0a84ff" }}>{p.kind === "mcp" ? "M" : "H"}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15.5px] font-medium">{p.name}</div>
                <div className="truncate text-[12.5px] text-label2">{p.endpoint || "no endpoint"}</div>
              </div>
              <button onClick={() => runTest(p)} className="press rounded-full bg-fill px-3 py-1.5 text-[13px] font-semibold text-[#007aff]">{busy === p.id ? "…" : "Test"}</button>
              <button onClick={() => savePlugins(plugins.filter((x) => x.id !== p.id))} className="press flex h-8 w-8 items-center justify-center rounded-full bg-fill text-[#ff3b30]"><Trash2 size={14} /></button>
            </div>
            {notes[p.id] && <div className={cn("mt-1.5 pl-9 text-[12px] leading-snug", notes[p.id].startsWith("✓") ? "text-[#248a3d]" : "text-[#ff3b30]")}>{notes[p.id]}</div>}
          </div>
        ))}
        <Row icon={<Plus size={16} />} iconBg="#007aff" title="Add plugin" subtitle="MCP server or HTTPS endpoint" onClick={() => { setDraft(newPlugin()); setAddOpen(true); }} chevron />
      </Group>

      <Group header="Cloudflare Workers · cloud bridge" footer="Deploy a Worker that proxies blocked APIs and serves /mcp. Needs a token with Workers Scripts:Edit.">
        <Field label="Account ID"><input value={cf.accountId ?? ""} onChange={(e) => setSettings((s) => ({ ...s, cloudflare: { ...s.cloudflare, accountId: e.target.value.trim() } }))} placeholder="023e105f4ecef8ad9ca31a8372d0c353" className={inputCls} /></Field>
        <Field label="API token"><input type="password" value={cf.apiToken ?? ""} onChange={(e) => setSettings((s) => ({ ...s, cloudflare: { ...s.cloudflare, apiToken: e.target.value.trim() } }))} placeholder="Cloudflare API token" className={inputCls} /></Field>
        <Field label="Worker name"><input value={cf.workerName ?? "nspace-bridge"} onChange={(e) => setSettings((s) => ({ ...s, cloudflare: { ...s.cloudflare, workerName: e.target.value } }))} className={inputCls} /></Field>
        <Field label="Worker URL"><input value={cf.workerUrl ?? ""} onChange={(e) => setSettings((s) => ({ ...s, cloudflare: { ...s.cloudflare, workerUrl: e.target.value.trim() } }))} placeholder="https://nspace-bridge.you.workers.dev" className={inputCls} /></Field>
        <Row title="Use cloud proxy" subtitle="Route provider calls through the Worker when the local server is offline"
          right={<Toggle on={!!cf.useCloudProxy} onChange={(v) => setSettings((s) => ({ ...s, cloudflare: { ...s.cloudflare, useCloudProxy: v } }))} />} />
        <div className="flex items-center gap-2 px-4 py-3">
          <button onClick={verifyCf} className="press rounded-full bg-fill px-4 py-2 text-[13.5px] font-semibold text-label">{busy === "verify" ? "Checking…" : "Verify token"}</button>
          <button onClick={deploy} className="press flex items-center gap-1.5 rounded-full bg-[#007aff] px-4 py-2 text-[13.5px] font-semibold text-white">{busy === "cf" ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}Deploy bridge</button>
          {cf.workerUrl && <a href={`${cf.workerUrl.replace(/\/$/, "")}/health`} target="_blank" rel="noreferrer" className="press flex items-center gap-1 text-[13px] font-semibold text-[#007aff]"><ExternalLink size={13} />Health</a>}
        </div>
        {cfNote && <div className={cn("px-4 pb-3 text-[12.5px]", cfNote.startsWith("✓") ? "text-[#248a3d]" : "text-[#ff3b30]")}>{cfNote}</div>}
      </Group>

      <Group header="Cloud browser · free tier" footer="Browserless free plan runs a real Chromium in the cloud: click, type and screenshot with no local server. Get a token at browserless.io.">
        <Field label="Endpoint"><input value={settings.cloudbrowser?.endpoint ?? ""} onChange={(e) => setSettings((st) => ({ ...st, cloudbrowser: { ...st.cloudbrowser, endpoint: e.target.value.trim() } }))} placeholder="https://production-sfo.browserless.io" className={inputCls} /></Field>
        <Field label="Token"><input type="password" value={settings.cloudbrowser?.token ?? ""} onChange={(e) => setSettings((st) => ({ ...st, cloudbrowser: { ...st.cloudbrowser, token: e.target.value.trim() } }))} placeholder="Browserless API token" className={inputCls} /></Field>
        <div className="flex items-center gap-2 px-1 pb-1">
          <button onClick={async () => { setBusy("cloud"); try { const t = await testCloud(cloudCfg(settings)); setCfNote("✓ Cloud browser ready · " + t); } catch (e: any) { setCfNote("✕ " + String(e?.message ?? e).slice(0, 140)); } finally { setBusy(null); } }} disabled={busy === "cloud" || !cloudReady(settings)} className="press flex h-9 items-center gap-1.5 rounded-full bg-[#007aff] px-4 text-[13.5px] font-semibold text-white disabled:opacity-40">{busy === "cloud" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Test cloud browser</button>
          <span className={cloudReady(settings) ? "text-[12.5px] text-[#34c759]" : "text-[12.5px] text-label3"}>{cloudReady(settings) ? "Token saved" : "No token yet"}</span>
        </div>
      </Group>

      <Group header="Exa AI · research" footer="Used by the search tool for neural web research with sources.">
        <Field label="API key"><input type="password" value={settings.research?.exaKey ?? ""} onChange={(e) => setSettings((s) => ({ ...s, research: { ...s.research, exaKey: e.target.value.trim(), useExa: true } }))} placeholder="exa-…" className={inputCls} /></Field>
        <Row title="Use Exa for search" subtitle="Neural results first, then the web fallback" right={<Toggle on={!!settings.research?.useExa} onChange={(v) => setSettings((s) => ({ ...s, research: { ...s.research, useExa: v } }))} />} />
      </Group>

      <Group header="Local & cloud routing">
        <Row icon={<Server size={16} />} iconBg="#8e8e93" title="Local Playwright server" subtitle={settings.server?.url} right={<Chip ok={localOn} label={localOn ? "Online" : "Offline"} />} />
        <Row icon={<Globe size={16} />} iconBg="#0a84ff" title="Cloud bridge" subtitle={cf.workerUrl || "Not deployed"} right={<Chip ok={cloudOn} label={cloudOn ? "Online" : "Idle"} />} />
        <Row icon={<RefreshCw size={16} />} iconBg="#34c759" title="Re-check now" subtitle="Ping both routes" onClick={async () => { const a = await checkServer(); setLocalOn(a); setCloudOn(await cfHealth(cf.workerUrl)); }} chevron />
      </Group>

      <Group header="App" footer="iOS: Safari → Share → Add to Home Screen. Android/desktop: the install prompt.">
        <Row icon={<Smartphone size={16} />} iconBg="#007aff" title="Install nSpace" subtitle={installEvt ? "Tap to install" : "Add to Home Screen"} onClick={() => { if (installEvt) installEvt.prompt(); else showToast("Safari → Share → Add to Home Screen"); }} chevron />
        <Row icon={<Check size={16} />} iconBg="#34c759" title="Standalone mode" subtitle={typeof matchMedia !== "undefined" && matchMedia("(display-mode: standalone)").matches ? "Running as an app" : "Running in the browser"} />
      </Group>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add plugin" size="md"
        right={<button onClick={() => { if (!draft.endpoint.trim()) return showToast("Add an endpoint first"); savePlugins([{ ...draft }, ...plugins]); setAddOpen(false); showToast("Plugin added"); }} className="rounded-full bg-[#007aff] px-3.5 py-1.5 text-[13.5px] font-semibold text-white">Add</button>}>
        <div className="px-1 pb-6">
          <Group>
            <Field label="Name"><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputCls} /></Field>
            <Field label="Type">
              <div className="flex gap-1.5">
                {(["mcp", "http"] as const).map((k) => (
                  <button key={k} onClick={() => setDraft({ ...draft, kind: k })} className={cn("press rounded-lg px-3 py-1.5 text-[13px] font-semibold", draft.kind === k ? "bg-[#007aff] text-white" : "bg-grouped text-label")}>{k === "mcp" ? "MCP server" : "HTTP endpoint"}</button>
                ))}
              </div>
            </Field>
            <Field label="Endpoint"><input value={draft.endpoint} onChange={(e) => setDraft({ ...draft, endpoint: e.target.value.trim() })} placeholder="https://example.com/mcp" className={inputCls} /></Field>
            {draft.kind === "http" && (
              <Field label="Method"><div className="flex gap-1.5">{(["GET", "POST"] as const).map((m) => (
                <button key={m} onClick={() => setDraft({ ...draft, method: m })} className={cn("press rounded-lg px-3 py-1.5 text-[13px] font-semibold", draft.method === m ? "bg-[#007aff] text-white" : "bg-grouped text-label")}>{m}</button>
              ))}</div></Field>
            )}
            <Field label="Auth header"><input value={draft.authHeader} onChange={(e) => setDraft({ ...draft, authHeader: e.target.value })} placeholder="Authorization" className={inputCls} /></Field>
            <Field label="Auth value"><input type="password" value={draft.authValue} onChange={(e) => setDraft({ ...draft, authValue: e.target.value })} placeholder="Bearer …" className={inputCls} /></Field>
            <Field label="Note"><input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="What it does" className={inputCls} /></Field>
          </Group>
        </div>
      </Sheet>
    </div>
  );
}
