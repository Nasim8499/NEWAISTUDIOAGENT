// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Search, Check, X, ExternalLink, ChevronRight, ArrowLeft, FileText, FolderOpen, GitBranch, Send, Save, AlertTriangle, Clock } from "lucide-react";
import { useStore, useRuntime } from "../lib/store";
import { streamChat } from "../lib/providers";
import { ghUser, ghRepos, ghRepo, ghContents, ghReadFile, ghWriteFile, ghCommits, ghBranches, ghSearchRepos, b64decode } from "../lib/connectors";
import { Sheet, Group, Row, Field, inputCls, Pill } from "./ui";
import { cn } from "../utils/cn";

const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "now"; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return new Date(iso).toLocaleDateString();
};

export function useGitHub() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const token = (settings.connectors?.github?.token ?? "").trim();
  const setGithub = (p: Partial<typeof settings.github>) => setSettings((s) => ({ ...s, github: { ...s.github, ...p } }));
  const saveToken = (t: string) => setSettings((s) => ({ ...s, connectors: { ...s.connectors, github: { ...(s.connectors?.github ?? {}), token: t } } }));
  return { settings, token, saveToken, github: settings.github, setGithub };
}

/** Compact GitHub card for the Profile page. */
export function GitHubCard({ onOpen }: { onOpen: () => void }) {
  const { token, github, setGithub } = useGitHub();
  const toast = useRuntime((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState(github.login);

  const verify = async () => {
    setBusy(true);
    try {
      const u = await ghUser(token);
      setLogin(u.login); setGithub({ login: u.login });
      toast(`GitHub connected as @${u.login}`);
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 90)); }
    setBusy(false);
  };

  return (
    <div className="mx-4 mb-6 md:mx-7">
      <div className="lg-panel overflow-hidden rounded-[20px]">
        <div className="flex items-center gap-3 p-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-[13px] bg-[#24292f] text-[13px] font-black text-white">GH</span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-semibold">GitHub</div>
            <div className="truncate text-[13px] text-label2">
              {!token ? "Connect your account to let agents update your repos" : login ? `@${login} · ${github.repo || "no repo selected"}` : "Token saved · tap verify"}
            </div>
          </div>
          {!token ? (
            <button onClick={onOpen} className="press rounded-full bg-[#24292f] px-4 py-2 text-[14px] font-semibold text-white">Connect</button>
          ) : !login ? (
            <button onClick={verify} disabled={busy} className="press rounded-full bg-grouped px-3 py-2 text-[13.5px] font-semibold text-[#007aff]">{busy ? <Loader2 size={14} className="animate-spin" /> : "Verify"}</button>
          ) : (
            <button onClick={onOpen} className="press rounded-full bg-grouped px-3 py-2 text-[13.5px] font-semibold text-[#007aff]">Repos</button>
          )}
        </div>
        {login && github.repo && (
          <button onClick={onOpen} className="press flex w-full items-center gap-2 px-4 py-3 text-left shadow-[inset_0_0.5px_0_var(--sep)]">
            <GitBranch size={15} className="text-label2" />
            <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium">{github.repo}</span>
            <span className="rounded-full bg-fill px-2 py-0.5 text-[12px] text-label2">{github.branch || "main"}</span>
            <ChevronRight size={16} className="text-label3" />
          </button>
        )}
      </div>
    </div>
  );
}

/** Full GitHub workspace: connect, choose a repo, browse files, edit and commit, or hand a task to an agent. */
export default function GitHubPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { token, saveToken, github, setGithub } = useGitHub();
  const bots = useStore((s) => s.bots);
  const keys = useStore((s) => s.settings.keys);
  const toast = useRuntime((s) => s.showToast);

  const [step, setStep] = useState<"connect" | "repos" | "repo">("connect");
  const [tokenDraft, setTokenDraft] = useState(token);
  const [busy, setBusy] = useState(false);
  const [repos, setRepos] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"files" | "commits" | "task">("files");
  const [path, setPath] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [file, setFile] = useState<{ path: string; sha?: string; content: string } | null>(null);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  const [commits, setCommits] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [task, setTask] = useState("");
  const [proposal, setProposal] = useState("");
  const [agentBusy, setAgentBusy] = useState(false);

  const repo = github.repo;
  const branch = github.branch || "main";
  const mainBot = bots.find((b) => b.main) ?? bots[0];

  useEffect(() => { if (open) { setStep(token && github.repo ? "repo" : token ? "repos" : "connect"); setTokenDraft(token); } }, [open]);
  useEffect(() => { if (step === "repo" && repo) loadDir(""); }, [step, repo, branch]);

  const loadDir = async (p: string) => {
    setBusy(true); setFile(null); setPath(p);
    try {
      const j = await ghContents(token, repo, p, branch);
      setItems(Array.isArray(j) ? j : [{ ...j, type: "file" }]);
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 90)); setItems([]); }
    setBusy(false);
  };

  const openFile = async (p: string) => {
    setBusy(true);
    try {
      const f = await ghReadFile(token, repo, p, branch);
      if (f.kind === "dir") { await loadDir(p); return; }
      setFile({ path: f.path, sha: f.sha, content: f.content });
      setDraft(f.content); setMessage(`Update ${f.path}`);
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 90)); }
    setBusy(false);
  };

  const loadCommits = async () => {
    try { setCommits(await ghCommits(token, repo, branch)); } catch (e: any) { toast(String(e?.message ?? e).slice(0, 90)); }
  };
  const loadBranches = async () => {
    try { setBranches(await ghBranches(token, repo)); } catch { /* */ }
  };

  const connect = async () => {
    setBusy(true);
    try {
      const u = await ghUser(tokenDraft.trim());
      saveToken(tokenDraft.trim());
      setGithub({ login: u.login });
      const list = await ghRepos(tokenDraft.trim());
      setRepos(list); setStep("repos");
      toast(`Connected as @${u.login}`);
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 110)); }
    setBusy(false);
  };

  const searchRepos = async () => {
    if (!q.trim()) return;
    setBusy(true);
    try { const j = await ghSearchRepos(token, q.trim()); setRepos(j.items ?? []); } catch (e: any) { toast(String(e?.message ?? e).slice(0, 90)); }
    setBusy(false);
  };

  const pickRepo = async (r: any) => {
    setGithub({ repo: r.full_name, branch: r.default_branch || "main" });
    setStep("repo"); setTab("files");
    setTimeout(() => { loadBranches(); }, 200);
    toast(`${r.full_name} selected`);
  };

  const commit = async (content: string, target?: string) => {
    const p = target || file?.path;
    if (!p) { toast("Open a file first"); return; }
    setBusy(true);
    try {
      let sha = file?.path === p ? file?.sha : undefined;
      if (!sha) { try { const f = await ghReadFile(token, repo, p, branch); sha = f.kind === "file" ? f.sha : undefined; } catch { /* new file */ } }
      const j = await ghWriteFile(token, repo, p, content, message || `Update ${p}`, sha, branch);
      toast(`Committed ${j?.commit?.sha?.slice(0, 7) ?? ""} to ${branch}`);
      setFile({ path: p, sha: j?.content?.sha, content });
      setProposal("");
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 110)); }
    setBusy(false);
  };

  const askAgent = async () => {
    if (!task.trim() || !mainBot) return;
    setAgentBusy(true); setProposal("");
    try {
      const ctx = file ? `File: ${file.path}\n\n${file.content.slice(0, 12000)}` : `Repository: ${repo}\nFolder: ${path || "/"}\nFiles: ${items.map((i) => i.name).slice(0, 60).join(", ")}`;
      const out = await streamChat({
        provider: mainBot.provider, model: mainBot.model, apiKey: keys[mainBot.provider], agentId: mainBot.provider === "base44" ? mainBot.agentId : undefined,
        messages: [
          { role: "system", content: "You are a senior engineer editing a GitHub repository. Return ONLY the complete new file content, no explanations, no markdown fences. Keep the existing framework, styling and conventions." },
          { role: "user", content: `Task: ${task}\n\n${ctx}` },
        ],
      });
      const clean = out.replace(/^```[\w]*\n?/, "").replace(/```\s*$/, "");
      setProposal(clean);
    } catch (e: any) { toast(String(e?.message ?? e).slice(0, 110)); }
    setAgentBusy(false);
  };

  const list = useMemo(() => items.filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1)), [items, q]);
  const crumbs = path ? path.split("/") : [];

  return (
    <Sheet open={open} onClose={onClose} title="GitHub" size="full">
      <div className="px-4 pb-10 md:px-6">
        {step === "connect" && (
          <>
            <div className="mb-5 flex flex-col items-center pt-2 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-[#24292f] text-[18px] font-black text-white">GH</span>
              <div className="mt-3 text-[20px] font-bold">Connect GitHub</div>
              <div className="mt-1 max-w-sm text-[14px] text-label2">Paste a personal access token, then pick any repository. Agents can read files and commit changes you approve.</div>
            </div>
            <Group header="Personal access token" footer="Classic token needs the repo scope. Fine-grained token needs Contents (read & write) and Metadata (read). The token stays on this device.">
              <Field label="Token"><input type="password" value={tokenDraft} onChange={(e) => setTokenDraft(e.target.value.trim())} placeholder="ghp_… or github_pat_…" autoComplete="off" spellCheck={false} className={inputCls} /></Field>
            </Group>
            <button disabled={tokenDraft.length < 10 || busy} onClick={connect} className="press mb-3 w-full rounded-[14px] bg-[#24292f] py-3.5 text-[16px] font-semibold text-white disabled:opacity-40">{busy ? "Verifying…" : "Connect & list repositories"}</button>
            <a href="https://github.com/settings/tokens/new?scopes=repo&description=nSpace" target="_blank" rel="noreferrer" className="press flex items-center justify-center gap-1.5 rounded-[14px] bg-grouped py-3 text-[14.5px] font-semibold text-[#007aff]"><ExternalLink size={15} />Create a token on GitHub</a>
          </>
        )}

        {step === "repos" && (
          <>
            <div className="mb-3 flex items-center gap-2">
              <div className="flex h-10 flex-1 items-center gap-2 rounded-[12px] bg-fill px-3">
                <Search size={15} className="text-label2" />
                <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && searchRepos()} placeholder="Filter or search all of GitHub" className="w-full bg-transparent text-[15px] outline-none placeholder:text-label3" />
              </div>
              <button onClick={searchRepos} className="press rounded-[12px] bg-[#007aff] px-3 py-2.5 text-[13.5px] font-semibold text-white">Search</button>
            </div>
            <div className="mb-2 flex items-center px-1 text-[12.5px] uppercase text-label2"><span className="flex-1">Your repositories · {repos.length}</span>{busy && <Loader2 size={13} className="animate-spin" />}</div>
            <div className="overflow-hidden rounded-[14px] bg-surface">
              {repos.filter((r) => !q || (r.full_name ?? "").toLowerCase().includes(q.toLowerCase())).map((r) => (
                <button key={r.id} onClick={() => pickRepo(r)} className="flex w-full items-center gap-3 px-4 py-3 text-left shadow-[inset_0_-0.5px_0_var(--sep)] active:bg-fill">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fill text-[11px] font-bold">{r.private ? "🔒" : "📁"}</span>
                  <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-medium">{r.name}</div><div className="truncate text-[12.5px] text-label2">{r.full_name} · {r.default_branch} · updated {ago(r.updated_at)}</div></div>
                  <ChevronRight size={16} className="text-label3" />
                </button>
              ))}
              {repos.length === 0 && !busy && <div className="py-10 text-center text-[14px] text-label2">No repositories loaded</div>}
            </div>
          </>
        )}

        {step === "repo" && (
          <>
            <div className="mb-3 flex items-center gap-2">
              <button onClick={() => setStep("repos")} className="press flex h-9 w-9 items-center justify-center rounded-full bg-fill text-label2"><ArrowLeft size={16} /></button>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[16px] font-semibold">{repo}</div>
                <div className="flex items-center gap-1 text-[12.5px] text-label2"><GitBranch size={11} />
                  <select value={branch} onChange={(e) => setGithub({ branch: e.target.value })} className="max-w-[160px] bg-transparent text-[12.5px] text-[#007aff] outline-none">
                    {[branch, ...branches.map((b) => b.name).filter((n) => n !== branch)].map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                  <span>· @{github.login}</span>
                </div>
              </div>
              <a href={`https://github.com/${repo}`} target="_blank" rel="noreferrer" className="press flex h-9 w-9 items-center justify-center rounded-full bg-fill text-label2"><ExternalLink size={15} /></a>
            </div>

            <div className="mb-3 flex rounded-[10px] bg-fill p-[3px]">
              {[["files", "Files"], ["commits", "Commits"], ["task", "Agent task"]].map(([k, l]) => (
                <button key={k} onClick={() => { setTab(k); if (k === "commits") loadCommits(); }} className={cn("flex-1 rounded-[8px] py-1.5 text-[13.5px] font-semibold transition-all", tab === k ? "bg-surface text-label shadow-sm" : "text-label2")}>{l}</button>
              ))}
            </div>

            {tab === "files" && !file && (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-1 px-1 text-[13px] text-label2">
                  <button onClick={() => loadDir("")} className="text-[#007aff]">{repo.split("/")[1]}</button>
                  {crumbs.map((c, i) => (
                    <span key={i} className="flex items-center gap-1">
                      <ChevronRight size={12} />
                      <button onClick={() => loadDir(crumbs.slice(0, i + 1).join("/"))} className="text-[#007aff]">{c}</button>
                    </span>
                  ))}
                  {busy && <Loader2 size={13} className="animate-spin" />}
                </div>
                <div className="overflow-hidden rounded-[14px] bg-surface">
                  {path && (
                    <button onClick={() => loadDir(crumbs.slice(0, -1).join("/"))} className="flex w-full items-center gap-3 px-4 py-2.5 text-left shadow-[inset_0_-0.5px_0_var(--sep)] active:bg-fill">
                      <FolderOpen size={16} className="text-label2" /><span className="text-[14.5px] text-label2">..</span>
                    </button>
                  )}
                  {list.map((i) => (
                    <button key={i.path} onClick={() => (i.type === "dir" ? loadDir(i.path) : openFile(i.path))} className="flex w-full items-center gap-3 px-4 py-2.5 text-left shadow-[inset_0_-0.5px_0_var(--sep)] active:bg-fill">
                      {i.type === "dir" ? <FolderOpen size={16} className="text-[#007aff]" /> : <FileText size={16} className="text-label2" />}
                      <span className="min-w-0 flex-1 truncate text-[14.5px]">{i.name}</span>
                      {i.size ? <span className="text-[11.5px] text-label3">{(i.size / 1024).toFixed(1)}k</span> : null}
                    </button>
                  ))}
                  {list.length === 0 && !busy && <div className="py-10 text-center text-[14px] text-label2">Empty folder</div>}
                </div>
              </>
            )}

            {tab === "files" && file && (
              <>
                <div className="mb-2 flex items-center gap-2">
                  <button onClick={() => { setFile(null); setDraft(""); }} className="press flex h-8 items-center gap-1 rounded-full bg-fill px-2.5 text-[13px] font-semibold text-label"><ArrowLeft size={13} />Files</button>
                  <div className="min-w-0 flex-1 truncate text-[13px] text-label2">{file.path}</div>
                </div>
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={18} spellCheck={false} className="w-full resize-y rounded-[14px] border border-sep bg-surface p-3 font-mono text-[12.5px] leading-relaxed outline-none" />
                <div className="mt-2 flex items-center gap-2 rounded-[12px] bg-fill px-3">
                  <Save size={14} className="text-label2" />
                  <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Commit message" className="h-10 w-full bg-transparent text-[14px] outline-none placeholder:text-label3" />
                  <button disabled={busy || draft === file.content} onClick={() => commit(draft)} className="press shrink-0 rounded-full bg-[#34c759] px-3.5 py-1.5 text-[13px] font-semibold text-white disabled:opacity-40">Commit</button>
                </div>
                <div className="mt-2 text-[12px] text-label2">Editing on <b>{branch}</b>. Changes go straight to GitHub; Lovable picks them up after it syncs.</div>
              </>
            )}

            {tab === "commits" && (
              <div className="overflow-hidden rounded-[14px] bg-surface">
                {commits.length === 0 && <div className="py-10 text-center text-[14px] text-label2">No commits loaded</div>}
                {commits.map((c) => (
                  <a key={c.sha} href={c.html_url} target="_blank" rel="noreferrer" className="flex items-start gap-3 px-4 py-3 shadow-[inset_0_-0.5px_0_var(--sep)] active:bg-fill">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fill text-[10px] font-bold">{c.sha.slice(0, 4)}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium">{c.commit?.message?.split("\n")[0]}</div>
                      <div className="flex items-center gap-1 text-[12px] text-label2"><Clock size={10} />{ago(c.commit?.author?.date)} · {c.commit?.author?.name}</div>
                    </div>
                  </a>
                ))}
              </div>
            )}

            {tab === "task" && (
              <>
                <Group header="Give an agent a repo task" footer={`Runs on ${mainBot?.name ?? "your main agent"}. You review the generated file before anything is committed.`}>
                  <div className="p-3">
                    <textarea value={task} onChange={(e) => setTask(e.target.value)} rows={4} placeholder={file ? `e.g. In ${file.path}, add a PWA install prompt and keep the liquid-glass styling` : "Open a file first, then describe the change you want"} className="w-full resize-none bg-transparent text-[15px] outline-none placeholder:text-label3" />
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-[12px] text-label2">{file ? file.path : "no file open"}</span>
                      <div className="flex-1" />
                      <button disabled={!task.trim() || !file || agentBusy} onClick={askAgent} className="press flex items-center gap-1.5 rounded-full bg-[#007aff] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-40">{agentBusy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{agentBusy ? "Thinking…" : "Ask agent"}</button>
                    </div>
                  </div>
                </Group>
                {proposal && (
                  <div className="mb-4">
                    <div className="mb-1.5 flex items-center gap-2 px-1 text-[13px] text-label2"><AlertTriangle size={13} className="text-[#ff9500]" />Review the proposed file, then commit</div>
                    <textarea value={proposal} onChange={(e) => setProposal(e.target.value)} rows={18} spellCheck={false} className="w-full resize-y rounded-[14px] border border-sep bg-surface p-3 font-mono text-[12.5px] leading-relaxed outline-none" />
                    <div className="mt-2 flex gap-2">
                      <button disabled={busy} onClick={() => commit(proposal)} className="press flex-1 rounded-[12px] bg-[#34c759] py-3 text-[15px] font-semibold text-white disabled:opacity-40">{busy ? "Committing…" : `Commit to ${branch}`}</button>
                      <button onClick={() => setProposal("")} className="press rounded-[12px] bg-fill px-4 text-[15px] font-semibold text-label"><X size={16} /></button>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="mt-5 flex items-center gap-2">
              <button onClick={() => { loadDir(path); loadBranches(); }} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-2 text-[13px] font-semibold text-label"><RefreshCw size={13} />Refresh</button>
              <div className="flex-1" />
              <Pill color="#34c759">{github.login ? "Connected" : "Token saved"}</Pill>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
