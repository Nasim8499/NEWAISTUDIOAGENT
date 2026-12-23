// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, FolderOpen, Loader2, LogOut, Mail, FileText, RefreshCw, Send, Upload, Plus, HardDrive, ArrowLeft } from "lucide-react";
import { useStore, useRuntime } from "../lib/store";
import { connectGoogle, googleAlive, googleOrigin, gmailList, driveList, docsCreate, driveUploadText } from "../lib/google";
import { LargeTitle, Group, Row, Field, inputCls, Pill } from "./ui";
import { cn } from "../utils/cn";

const ago = (t?: number) => {
  if (!t) return "never";
  const s = Math.max(0, (Date.now() - (t - 3_540_000)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
};

export default function WorkspaceView() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const toast = useRuntime((s) => s.showToast);

  const stored = settings.connectors?.google ?? {};
  const connected = googleAlive(stored);
  const [clientId, setClientId] = useState(stored.clientId ?? "");
  const [busy, setBusy] = useState<"" | "connect" | "emails" | "drive" | "doc" | "upload">("");
  const [emails, setEmails] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [created, setCreated] = useState<{ url: string; label: string } | null>(null);
  const [docTitle, setDocTitle] = useState("nSpace note");
  const [docBody, setDocBody] = useState("");
  const [view, setView] = useState<"home" | "emails" | "drive">("home");

  const saveGoogle = (p: Record<string, any>) =>
    setSettings((s) => ({ ...s, connectors: { ...s.connectors, google: { ...(s.connectors?.google ?? {}), ...p } } }));

  useEffect(() => { setClientId(stored.clientId ?? ""); }, [stored.clientId]);

  const connect = async () => {
    setBusy("connect");
    try {
      const s = await connectGoogle(clientId, stored.email);
      saveGoogle({ clientId: clientId.trim(), token: s.token, expiresAt: s.expiresAt, email: s.email ?? stored.email ?? "", connectedAt: Date.now() });
      toast(s.email ? `Google connected · ${s.email}` : "Google connected");
    } catch (e: any) {
      const m = String(e?.message ?? e);
      toast(/origin|client/i.test(m) ? "Add this origin to your OAuth client: " + googleOrigin() : m.slice(0, 110));
    }
    setBusy("");
  };

  const disconnect = () => {
    saveGoogle({ token: "", expiresAt: 0 });
    setEmails([]); setFiles([]); setView("home");
    toast("Google disconnected");
  };

  const loadEmails = async () => {
    setBusy("emails"); setView("emails");
    try { setEmails(await gmailList(stored.token, "", 8)); }
    catch (e: any) { toast(String(e?.message ?? e).slice(0, 110)); }
    setBusy("");
  };

  const loadDrive = async () => {
    setBusy("drive"); setView("drive");
    try { setFiles(await driveList(stored.token, "", 12)); }
    catch (e: any) { toast(String(e?.message ?? e).slice(0, 110)); }
    setBusy("");
  };

  const createDoc = async () => {
    setBusy("doc");
    try {
      const d = await docsCreate(stored.token, docTitle || "nSpace note", docBody);
      setCreated({ url: d.url, label: docTitle || "nSpace note" });
      setDocBody("");
      toast("Google Doc created");
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 110)); }
    setBusy("");
  };

  const uploadNote = async () => {
    if (!docBody.trim()) { toast("Write something first"); return; }
    setBusy("upload");
    try {
      const f = await driveUploadText(stored.token, `${docTitle || "nSpace note"}.md`, docBody);
      setCreated({ url: f.webViewLink, label: f.name });
      toast("Saved to Drive");
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 110)); }
    setBusy("");
  };

  const apps = useMemo(() => ([
    { id: "gmail", name: "Gmail", glyph: "M", color: "#ea4335", desc: connected ? "Read and send mail" : "Connect to read & send", on: loadEmails },
    { id: "docs", name: "Google Docs", glyph: "D", color: "#4285f4", desc: connected ? "Create documents" : "Connect to write docs", on: () => setView("home") },
    { id: "drive", name: "Google Drive", glyph: "DR", color: "#fbbc04", desc: connected ? "Browse and upload" : "Connect to store files", on: loadDrive },
  ]), [connected]);

  return (
    <div className="h-full overflow-y-auto pb-12">
      <LargeTitle title="Workspace" sub="Gmail, Google Docs and Drive — one tap to connect, then agents can use them." />

      {/* one-click connect */}
      <div className="mx-4 mb-6 md:mx-7">
        <div className="lg-panel rounded-[20px] p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-white text-[20px] font-black shadow-sm" style={{ color: "#4285f4" }}>G</span>
            <div className="min-w-0 flex-1">
              <div className="text-[16.5px] font-semibold">Google Workspace</div>
              <div className="truncate text-[13px] text-label2">{connected ? `Connected · ${stored.email || "Google account"} · ${ago(stored.connectedAt)}` : "Not connected"}</div>
            </div>
            {connected ? (
              <Pill color="#34c759"><Check size={13} />On</Pill>
            ) : (
              <button onClick={connect} disabled={busy === "connect"} className="press flex items-center gap-1.5 rounded-full bg-[#4285f4] px-4 py-2 text-[14px] font-semibold text-white shadow-[0_6px_18px_rgba(66,133,244,.35)] disabled:opacity-50">
                {busy === "connect" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Connect
              </button>
            )}
          </div>

          {!connected && (
            <div className="mt-3">
              <div className="flex items-center gap-2 rounded-[12px] bg-grouped px-3">
                <span className="text-[11px] font-bold text-[#4285f4]">ID</span>
                <input value={clientId} onChange={(e) => setClientId(e.target.value.trim())} placeholder="Google OAuth client ID (….apps.googleusercontent.com)" autoComplete="off" spellCheck={false} className="h-10 w-full bg-transparent font-mono text-[13px] outline-none placeholder:text-label3" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-label2">
                <span>Authorised origin: <b className="font-mono">{googleOrigin()}</b></span>
                <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold text-[#007aff]"><ExternalLink size={11} />Create client</a>
              </div>
            </div>
          )}

          {connected && (
            <div className="mt-3 flex items-center gap-2">
              <button onClick={connect} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-label"><RefreshCw size={12} />Refresh access</button>
              <button onClick={disconnect} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#ff3b30]"><LogOut size={12} />Disconnect</button>
            </div>
          )}
        </div>
      </div>

      {/* apps */}
      <div className="mb-7 grid grid-cols-1 gap-2 px-4 sm:grid-cols-3 md:px-7">
        {apps.map((a) => (
          <button key={a.id} onClick={connected ? a.on : connect} disabled={busy === a.id || busy === "connect"} className="press lg-panel flex items-center gap-3 rounded-[16px] p-3.5 text-left hover:-translate-y-0.5 disabled:opacity-60">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[12px] font-black text-white" style={{ background: a.color }}>{a.glyph}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-semibold">{a.name}</div>
              <div className="truncate text-[12px] text-label2">{a.desc}</div>
            </div>
            {busy === a.id ? <Loader2 size={15} className="animate-spin text-label2" /> : <span className={cn("h-2 w-2 rounded-full", connected ? "bg-[#34c759]" : "bg-label3/40")} />}
          </button>
        ))}
      </div>

      {/* inbox */}
      {view === "emails" && (
        <div className="px-4 md:px-7">
          <div className="mb-2 flex items-center gap-2">
            <button onClick={() => setView("home")} className="press flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label2"><ArrowLeft size={15} /></button>
            <span className="flex-1 text-[13px] uppercase text-label2">Recent mail · {emails.length}</span>
            <button onClick={loadEmails} className="press text-[13px] font-semibold text-[#007aff]">{busy === "emails" ? <Loader2 size={13} className="animate-spin" /> : "Reload"}</button>
          </div>
          <div className="overflow-hidden rounded-[14px] bg-surface">
            {emails.map((m) => (
              <div key={m.id} className="px-4 py-3 shadow-[inset_0_-0.5px_0_var(--sep)]">
                <div className="truncate text-[14.5px] font-medium">{m.subject}</div>
                <div className="truncate text-[12px] text-label2">{m.from} · {m.date}</div>
                <div className="mt-0.5 line-clamp-2 text-[12.5px] text-label2">{m.snippet}</div>
              </div>
            ))}
            {emails.length === 0 && busy !== "emails" && <div className="py-10 text-center text-[14px] text-label2">No messages</div>}
          </div>
        </div>
      )}

      {/* drive */}
      {view === "drive" && (
        <div className="px-4 md:px-7">
          <div className="mb-2 flex items-center gap-2">
            <button onClick={() => setView("home")} className="press flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label2"><ArrowLeft size={15} /></button>
            <span className="flex-1 text-[13px] uppercase text-label2">Drive · {files.length}</span>
            <button onClick={loadDrive} className="press text-[13px] font-semibold text-[#007aff]">{busy === "drive" ? <Loader2 size={13} className="animate-spin" /> : "Reload"}</button>
          </div>
          <div className="overflow-hidden rounded-[14px] bg-surface">
            {files.map((f) => (
              <a key={f.id} href={f.webViewLink} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3 shadow-[inset_0_-0.5px_0_var(--sep)] active:bg-fill">
                <FileText size={16} className="text-label2" />
                <div className="min-w-0 flex-1"><div className="truncate text-[14.5px]">{f.name}</div><div className="truncate text-[12px] text-label2">{f.mimeType} · {new Date(f.modifiedTime).toLocaleDateString()}</div></div>
                <ExternalLink size={14} className="text-label3" />
              </a>
            ))}
            {files.length === 0 && busy !== "drive" && <div className="py-10 text-center text-[14px] text-label2">No files</div>}
          </div>
        </div>
      )}

      {/* create */}
      {view === "home" && (
        <div className="px-4 md:px-7">
          <Group header="Create" footer="Docs and files land in your own Google account. Agents can do the same through the google tool.">
            <Field label="Title"><input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="nSpace note" className={inputCls} /></Field>
            <div className="px-4 pb-2">
              <textarea value={docBody} onChange={(e) => setDocBody(e.target.value)} rows={5} placeholder="Write or paste content…" className="w-full resize-y rounded-[12px] bg-grouped p-3 text-[14.5px] leading-relaxed outline-none placeholder:text-label3" />
            </div>
            <div className="flex gap-2 px-4 pb-3">
              <button onClick={createDoc} disabled={!connected || busy === "doc"} className="press flex flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#4285f4] py-2.5 text-[14px] font-semibold text-white disabled:opacity-40">{busy === "doc" ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}New Doc</button>
              <button onClick={uploadNote} disabled={!connected || busy === "upload"} className="press flex flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-fill py-2.5 text-[14px] font-semibold text-label disabled:opacity-40">{busy === "upload" ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}Save to Drive</button>
            </div>
          </Group>

          {created && (
            <a href={created.url} target="_blank" rel="noreferrer" className="press lg-panel mb-6 flex items-center gap-3 rounded-[16px] p-3.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#34c759] text-white"><Check size={16} strokeWidth={3} /></span>
              <div className="min-w-0 flex-1"><div className="truncate text-[14px] font-semibold">{created.label}</div><div className="truncate text-[12px] text-label2">Open in Google</div></div>
              <ExternalLink size={14} className="text-label3" />
            </a>
          )}

          <Group header="Agent access" footer="Once connected, every agent can search mail, read a thread, send a reply, list Drive files, create a Doc or save a note.">
            <Row icon={<Mail size={16} />} iconBg="#ea4335" title="Gmail" subtitle={connected ? "Read + send enabled" : "Not connected"} />
            <Row icon={<FileText size={16} />} iconBg="#4285f4" title="Google Docs" subtitle={connected ? "Create + append" : "Not connected"} />
            <Row icon={<HardDrive size={16} />} iconBg="#fbbc04" title="Google Drive" subtitle={connected ? "List + upload" : "Not connected"} />
            <Row icon={<Send size={16} />} iconBg="#34c759" title="Test in chat" subtitle="Ask an agent: “check my last 3 emails”" />
          </Group>
        </div>
      )}
    </div>
  );
}
