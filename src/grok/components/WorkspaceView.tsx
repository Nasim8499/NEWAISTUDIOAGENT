// @ts-nocheck
import { useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  Loader2,
  LogOut,
  Mail,
  FileText,
  RefreshCw,
  Send,
  Upload,
  Plus,
  HardDrive,
  ArrowLeft,
  Search,
  Reply,
  X,
  AlertCircle,
} from "lucide-react";
import { useRuntime } from "../lib/store";
import {
  googleSignIn,
  googleLogout,
  subscribeGoogleAuth,
  clearGoogleToken,
} from "../lib/google-auth";
import {
  gmailList,
  gmailRead,
  gmailReply,
  gmailSend,
  driveList,
  docsCreate,
  driveUploadText,
} from "../lib/google";
import { MenuButton } from "./ui";
import { cn } from "../utils/cn";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function extractEmailAddress(raw: string): string {
  const m = raw.match(/<([^>]+)>/);
  return (m ? m[1] : raw).trim();
}

export default function WorkspaceView({
  compact = false,
  initialTab = "gmail",
  standalone = false,
  pageTitle,
}: {
  compact?: boolean;
  initialTab?: "gmail" | "drive" | "docs";
  standalone?: boolean;
  pageTitle?: string;
}) {
  const toast = useRuntime((s) => s.showToast);

  const [authState, setAuthState] = useState<{ user: any; token: string | null; checking: boolean }>({
    user: null,
    token: null,
    checking: true,
  });
  const [signingIn, setSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [tab, setTab] = useState<"gmail" | "drive" | "docs">(initialTab);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setActiveMail(null);
  }, [initialTab]);

  // Gmail
  const [mailQuery, setMailQuery] = useState("");
  const [emails, setEmails] = useState<any[]>([]);
  const [mailLoaded, setMailLoaded] = useState(false);
  const [activeMail, setActiveMail] = useState<any | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");

  // Explicit Confirmation Dialog before sending any email
  const [confirmSend, setConfirmSend] = useState<{
    mode: "reply" | "new";
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
  } | null>(null);
  const [sending, setSending] = useState(false);

  // Drive
  const [driveQuery, setDriveQuery] = useState("");
  const [files, setFiles] = useState<any[]>([]);
  const [driveLoaded, setDriveLoaded] = useState(false);

  // Docs / Upload
  const [docTitle, setDocTitle] = useState("");
  const [docBody, setDocBody] = useState("");
  const [created, setCreated] = useState<{ url: string; label: string } | null>(null);

  useEffect(() => subscribeGoogleAuth(setAuthState), []);

  const token = authState.token;
  const user = authState.user;

  const handleAuthError = (err: any) => {
    const msg = String(err?.message ?? err);
    if (/401|UNAUTHENTICATED|invalid.*token|expired/i.test(msg)) {
      clearGoogleToken();
      setAuthNotice("আপনার Google সেশনের মেয়াদ শেষ হয়েছে। আবার Sign in করুন।");
      return;
    }
    setErrorMsg(msg.slice(0, 140));
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthNotice(null);
    setErrorMsg(null);
    try {
      const res = await googleSignIn();
      toast(`Connected · ${res.user.email || "Google"}`);
      loadEmails(res.accessToken, "");
      loadDrive(res.accessToken, "");
    } catch (e: any) {
      setAuthNotice(
        /popup-closed|cancelled/i.test(String(e?.code || e?.message))
          ? "Sign-in বাতিল হয়েছে। পপ-আপ allow করে আবার চেষ্টা করুন।"
          : String(e?.message ?? "Google sign-in failed").slice(0, 120),
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await googleLogout();
    setEmails([]);
    setFiles([]);
    setActiveMail(null);
    setMailLoaded(false);
    setDriveLoaded(false);
    toast("Google disconnected");
  };

  const loadEmails = async (tk = token, q = mailQuery) => {
    if (!tk) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const list = await gmailList(tk, q.trim(), 12);
      setEmails(list);
      setMailLoaded(true);
    } catch (e) {
      handleAuthError(e);
    } finally {
      setBusy(false);
    }
  };

  const openEmail = async (m: any) => {
    if (!token) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const full = await gmailRead(token, m.id);
      setActiveMail({ ...m, ...full });
      setReplyBody("");
    } catch (e) {
      handleAuthError(e);
    } finally {
      setBusy(false);
    }
  };

  const loadDrive = async (tk = token, q = driveQuery) => {
    if (!tk) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const list = await driveList(tk, q.trim(), 15);
      setFiles(list);
      setDriveLoaded(true);
    } catch (e) {
      handleAuthError(e);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    if (tab === "gmail" && !mailLoaded) loadEmails(token, "");
    if (tab === "drive" && !driveLoaded) loadDrive(token, "");
  }, [token, tab]);

  const executeConfirmedSend = async () => {
    if (!confirmSend || !token) return;
    setSending(true);
    try {
      if (confirmSend.mode === "reply") {
        await gmailReply(token, {
          to: confirmSend.to,
          subject: confirmSend.subject,
          body: confirmSend.body,
          threadId: confirmSend.threadId,
          inReplyTo: confirmSend.inReplyTo,
        });
        setReplyBody("");
        toast("Reply sent!");
      } else {
        await gmailSend(token, confirmSend.to, confirmSend.subject, confirmSend.body);
        setComposeOpen(false);
        setComposeTo("");
        setComposeSubject("");
        setComposeBody("");
        toast("Email sent!");
      }
      setConfirmSend(null);
      loadEmails(token, mailQuery);
    } catch (e) {
      handleAuthError(e);
      setConfirmSend(null);
    } finally {
      setSending(false);
    }
  };

  const handleCreateDoc = async () => {
    if (!token || !docTitle.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const d = await docsCreate(token, docTitle.trim(), docBody);
      setCreated({ url: d.url, label: docTitle.trim() });
      setDocBody("");
      toast("Google Doc তৈরি হয়েছে");
    } catch (e) {
      handleAuthError(e);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadDrive = async () => {
    if (!token || !docBody.trim()) {
      toast("আগে কিছু লিখুন");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const fname = `${(docTitle.trim() || "VisaHOBe-note").replace(/[^\w\u0980-\u09FF-]+/g, "-")}.md`;
      const f = await driveUploadText(token, fname, docBody);
      setCreated({ url: f.webViewLink, label: f.name });
      toast("Google Drive-এ সেভ হয়েছে");
      loadDrive(token, driveQuery);
    } catch (e) {
      handleAuthError(e);
    } finally {
      setBusy(false);
    }
  };

  const headerMeta =
    tab === "drive"
      ? {
          title: pageTitle || "Google Drive",
          sub: "Browse files, save PDFs & create Google Docs",
          icon: HardDrive,
          gradient: "linear-gradient(145deg,#34c759,#1a8f3d)",
        }
      : tab === "docs"
        ? {
            title: pageTitle || "Docs & Upload",
            sub: "Create formatted Google Docs or save to Drive",
            icon: FileText,
            gradient: "linear-gradient(145deg,#4285f4,#1a56db)",
          }
        : {
            title: pageTitle || "Gmail",
            sub: "Read inbox, search visa emails & send replies",
            icon: Mail,
            gradient: "linear-gradient(145deg,#ff453a,#d70015)",
          };
  const HeaderIcon = headerMeta.icon;

  const standaloneHeader = standalone ? (
    <header className="lg-bar pt-safe z-10 shrink-0">
      <div className="mx-auto flex h-[56px] max-w-[960px] items-center gap-3 px-3.5 md:h-[62px] md:px-7">
        <MenuButton />
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_12px_rgba(15,23,42,0.16)]"
          style={{ background: headerMeta.gradient }}
        >
          <HeaderIcon size={18} strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display truncate text-[17.5px] font-bold leading-tight text-label md:text-[19px]">
            {headerMeta.title}
          </h1>
          <div className="hidden truncate text-[12px] text-label2 sm:block">
            {headerMeta.sub}
          </div>
        </div>
        {token && tab === "gmail" && (
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#007aff] px-3.5 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(0,122,255,0.32)]"
          >
            <Plus size={15} strokeWidth={2.5} /> New Mail
          </button>
        )}
      </div>
    </header>
  ) : null;

  if (authState.checking) {
    return (
      <div className="flex h-full flex-col">
        {standaloneHeader}
        <div className="flex min-h-[220px] flex-1 items-center justify-center p-6">
          <Loader2 size={24} className="animate-spin text-[#0a84ff]" />
        </div>
      </div>
    );
  }

  // Signed-out Connect Screen (clean, zero mock data)
  if (!token) {
    return (
      <div className={cn("flex flex-col", standalone && "h-full overflow-y-auto")}>
        {standaloneHeader}
        <div className={cn("mx-auto w-full max-w-[600px]", compact ? "p-3" : "px-4 py-10 md:px-7")}>
          <div className="lg-card rounded-[28px] p-6 text-center sm:p-9">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] bg-white shadow-md">
              <GoogleIcon />
            </div>
            <h2 className="font-display mt-4 text-[22px] font-extrabold tracking-tight text-label">
              {standalone ? `Connect ${headerMeta.title}` : "Google Drive, Gmail & Docs"}
            </h2>
            <p className="mx-auto mt-2 max-w-[400px] text-[14.5px] leading-relaxed text-label2">
              এক ক্লিকে কানেক্ট করুন — VisaHOBe থেকে সরাসরি আপনার ইমেইল পড়া ও রিপ্লাই করা, এবং সব PDF/ডকুমেন্ট Google Drive-এ সেভ ও ব্রাউজ করুন।
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2 text-[12.5px] font-semibold text-label2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-fill/80 px-3 py-1.5">
                <Mail size={13.5} className="text-[#ea4335]" /> Gmail
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-fill/80 px-3 py-1.5">
                <HardDrive size={13.5} className="text-[#34c759]" /> Drive
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-fill/80 px-3 py-1.5">
                <FileText size={13.5} className="text-[#4285f4]" /> Docs
              </span>
            </div>

            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="press mx-auto mt-6 inline-flex h-[46px] items-center justify-center gap-2.5 rounded-full border border-[#dadce0] bg-white px-6 text-[15px] font-semibold text-[#1f1f1f] shadow-[0_4px_16px_rgba(0,0,0,.09)] transition-shadow hover:shadow-[0_8px_22px_rgba(0,0,0,.13)] disabled:opacity-60"
            >
              {signingIn ? <Loader2 size={17} className="animate-spin text-[#4285f4]" /> : <GoogleIcon />}
              <span>Sign in with Google</span>
            </button>

            {authNotice && (
              <div className="mt-4 flex items-center justify-center gap-1.5 rounded-2xl bg-[#ff9500]/12 px-4 py-2.5 text-[13px] text-[#c76a00] dark:text-[#ffb340]">
                <AlertCircle size={14} className="shrink-0" />
                <span>{authNotice}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex h-full flex-col", standalone ? "overflow-hidden" : "")}>
      {standaloneHeader}
      <div className={cn("min-h-0 flex-1 overflow-y-auto", compact ? "p-2.5" : "px-3.5 py-4 pb-12 md:px-7")}>
        <div className={cn("mx-auto w-full", standalone ? "max-w-[920px]" : "")}>
        {/* Account header strip */}
        <div className="lg-card mb-3.5 flex flex-wrap items-center gap-2.5 rounded-[20px] px-3.5 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
            <GoogleIcon />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-bold text-label">
              {user?.displayName || "Google Connected"}
            </div>
            <div className="truncate text-[12px] text-label2">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={() => (tab === "gmail" ? loadEmails() : loadDrive())}
            className="press lg-pill flex h-8 w-8 items-center justify-center rounded-full text-label2 hover:text-[#0a84ff]"
            title="Refresh"
          >
            <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="press lg-pill flex h-8 w-8 items-center justify-center rounded-full text-[#ff3b30]"
            title="Disconnect Google"
          >
            <LogOut size={14} />
          </button>
        </div>

      {/* Tabs */}
      <div className="mb-3 flex items-center gap-1.5">
        {(
          [
            { id: "gmail", label: "Gmail", icon: Mail, color: "#ea4335" },
            { id: "drive", label: "Drive", icon: HardDrive, color: "#fbbc04" },
            { id: "docs", label: "Docs & Save", icon: FileText, color: "#4285f4" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setActiveMail(null);
            }}
            className={cn(
              "press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-all",
              tab === t.id ? "bg-[#0a84ff] text-white shadow-sm" : "bg-fill/70 text-label2 hover:text-label",
            )}
          >
            <t.icon size={13} />
            <span>{t.label}</span>
          </button>
        ))}
        {tab === "gmail" && (
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="press ml-auto inline-flex h-8 items-center gap-1 rounded-full bg-[#34c759]/15 px-3 text-[12px] font-semibold text-[#1d7a36] dark:text-[#30d158]"
          >
            <Plus size={13} /> New
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="mb-3 flex items-center gap-2 rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-[12px] text-[#c4271d] dark:text-[#ff6961]">
          <AlertCircle size={13} className="shrink-0" />
          <span className="flex-1 truncate">{errorMsg}</span>
        </div>
      )}

      {/* GMAIL TAB */}
      {tab === "gmail" && !activeMail && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 rounded-full bg-fill/70 px-3 py-1.5">
            <Search size={13} className="shrink-0 text-label3" />
            <input
              value={mailQuery}
              onChange={(e) => setMailQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadEmails()}
              placeholder="ইমেইল খুঁজুন (e.g. visa, embassy, offer)..."
              className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-label3"
            />
          </div>

          {busy && !mailLoaded ? (
            <div className="space-y-2 pt-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-[16px] bg-fill/55" />
              ))}
            </div>
          ) : emails.length === 0 ? (
            <div className="rounded-[18px] bg-fill/40 py-10 text-center text-[13px] text-label2">
              কোনো ইমেইল পাওয়া যায়নি
            </div>
          ) : (
            <div className="divide-y divide-sep/50 overflow-hidden rounded-[18px] bg-[var(--surface)]/65 backdrop-blur-md">
              {emails.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => openEmail(m)}
                  className="press block w-full px-3.5 py-2.5 text-left hover:bg-fill/40"
                >
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-label">
                      {m.subject}
                    </span>
                    <span className="shrink-0 text-[10.5px] text-label3">
                      {m.date ? m.date.slice(0, 16) : ""}
                    </span>
                  </div>
                  <div className="truncate text-[11.5px] font-medium text-[#0a84ff]">{m.from}</div>
                  <div className="mt-0.5 line-clamp-1 text-[11.5px] text-label2">{m.snippet}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* GMAIL READER + REPLY */}
      {tab === "gmail" && activeMail && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setActiveMail(null)}
            className="press inline-flex items-center gap-1 rounded-full bg-fill/75 px-3 py-1 text-[12px] font-semibold text-label2"
          >
            <ArrowLeft size={13} /> Inbox
          </button>
          <div className="rounded-[20px] bg-[var(--surface)]/75 p-4 backdrop-blur-md">
            <h3 className="font-display text-[15.5px] font-extrabold text-label">
              {activeMail.subject}
            </h3>
            <div className="mt-1 text-[11.5px] text-label2">
              <span className="font-semibold text-label">{activeMail.from}</span>
              {activeMail.date ? ` · ${activeMail.date}` : ""}
            </div>
            <div className="mt-3 max-h-[280px] overflow-y-auto whitespace-pre-wrap break-words border-t border-sep/50 pt-3 text-[13px] leading-relaxed text-label">
              {activeMail.text || activeMail.snippet || "(Empty message)"}
            </div>
          </div>

          <div className="rounded-[20px] bg-[var(--surface)]/75 p-3 backdrop-blur-md">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-label2">
              <Reply size={12.5} className="text-[#0a84ff]" /> Reply to {extractEmailAddress(activeMail.from)}
            </div>
            <textarea
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              rows={3}
              placeholder="আপনার রিপ্লাই লিখুন..."
              className="w-full resize-none rounded-xl bg-fill/60 px-3 py-2 text-[13px] outline-none placeholder:text-label3"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                disabled={!replyBody.trim()}
                onClick={() =>
                  setConfirmSend({
                    mode: "reply",
                    to: extractEmailAddress(activeMail.from),
                    subject: activeMail.subject || "",
                    body: replyBody.trim(),
                    threadId: activeMail.threadId,
                    inReplyTo: activeMail.messageId,
                  })
                }
                className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0a84ff] px-3.5 text-[12px] font-semibold text-white disabled:opacity-45"
              >
                <Send size={12.5} /> Send Reply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DRIVE TAB */}
      {tab === "drive" && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 rounded-full bg-fill/70 px-3 py-1.5">
            <Search size={13} className="shrink-0 text-label3" />
            <input
              value={driveQuery}
              onChange={(e) => setDriveQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadDrive()}
              placeholder="Drive ফাইল খুঁজুন..."
              className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-label3"
            />
          </div>

          {busy && !driveLoaded ? (
            <div className="space-y-2 pt-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-[16px] bg-fill/55" />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="rounded-[18px] bg-fill/40 py-10 text-center text-[13px] text-label2">
              Google Drive-এ কোনো ফাইল পাওয়া যায়নি
            </div>
          ) : (
            <div className="divide-y divide-sep/50 overflow-hidden rounded-[18px] bg-[var(--surface)]/65 backdrop-blur-md">
              {files.map((f) => (
                <a
                  key={f.id}
                  href={f.webViewLink}
                  target="_blank"
                  rel="noreferrer"
                  className="press flex items-center gap-3 px-3.5 py-2.5 hover:bg-fill/40"
                >
                  <FileText size={15} className="shrink-0 text-[#4285f4]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-label">{f.name}</div>
                    <div className="truncate text-[10.5px] text-label2">
                      {f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : ""}
                    </div>
                  </div>
                  <ExternalLink size={12.5} className="shrink-0 text-label3" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DOCS & UPLOAD TAB */}
      {tab === "docs" && (
        <div className="space-y-2.5 rounded-[20px] bg-[var(--surface)]/70 p-3.5 backdrop-blur-md">
          <input
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="ডকুমেন্ট শিরোনাম (e.g. Australia 482 Checklist)"
            className="w-full rounded-xl bg-fill/65 px-3 py-2 text-[13px] font-semibold outline-none placeholder:text-label3"
          />
          <textarea
            value={docBody}
            onChange={(e) => setDocBody(e.target.value)}
            rows={5}
            placeholder="কনটেন্ট লিখুন বা পেস্ট করুন..."
            className="w-full resize-none rounded-xl bg-fill/65 px-3 py-2 text-[13px] outline-none placeholder:text-label3"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || !docTitle.trim()}
              onClick={handleCreateDoc}
              className="press flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#4285f4] py-2 text-[12.5px] font-semibold text-white disabled:opacity-45"
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} New Google Doc
            </button>
            <button
              type="button"
              disabled={busy || !docBody.trim()}
              onClick={handleUploadDrive}
              className="press flex flex-1 items-center justify-center gap-1.5 rounded-full bg-fill py-2 text-[12.5px] font-semibold text-label disabled:opacity-45"
            >
              <Upload size={13} /> Save to Drive
            </button>
          </div>
          {created && (
            <a
              href={created.url}
              target="_blank"
              rel="noreferrer"
              className="press flex items-center gap-2 rounded-xl bg-[#34c759]/12 px-3 py-2 text-[12.5px] font-semibold text-[#1d7a36] dark:text-[#30d158]"
            >
              <Check size={14} /> <span className="flex-1 truncate">{created.label}</span>
              <ExternalLink size={12.5} />
            </a>
          )}
        </div>
      )}

      {/* Compose New Email Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <div className="lg-card w-full max-w-md rounded-[24px] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-[15px] font-bold">New Email</h3>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill"
              >
                <X size={13} />
              </button>
            </div>
            <div className="space-y-2">
              <input
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                placeholder="To (e.g. client@example.com)"
                className="w-full rounded-xl bg-fill/65 px-3 py-2 text-[13px] outline-none"
              />
              <input
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                placeholder="Subject"
                className="w-full rounded-xl bg-fill/65 px-3 py-2 text-[13px] outline-none"
              />
              <textarea
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                rows={5}
                placeholder="Message..."
                className="w-full resize-none rounded-xl bg-fill/65 px-3 py-2 text-[13px] outline-none"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="press rounded-full bg-fill px-3.5 py-1.5 text-[12px] font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!composeTo.trim() || !composeBody.trim()}
                  onClick={() =>
                    setConfirmSend({
                      mode: "new",
                      to: composeTo.trim(),
                      subject: composeSubject.trim() || "VisaHOBe",
                      body: composeBody.trim(),
                    })
                  }
                  className="press inline-flex items-center gap-1 rounded-full bg-[#0a84ff] px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-45"
                >
                  <Send size={12} /> Send
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Send/Reply Confirmation Dialog (Mandatory) */}
      {confirmSend && (
        <div className="fixed inset-0 z-[98] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="lg-card w-full max-w-sm rounded-[24px] p-5">
            <h3 className="font-display text-[16px] font-extrabold text-label">
              Confirm Email {confirmSend.mode === "reply" ? "Reply" : "Send"}
            </h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-label2">
              এই ইমেইলটি কি সত্যিই পাঠাতে চান?
            </p>
            <div className="mt-3 space-y-1 rounded-xl bg-fill/60 p-3 text-[12px]">
              <div className="truncate">
                <span className="font-semibold text-label2">To:</span> {confirmSend.to}
              </div>
              <div className="truncate">
                <span className="font-semibold text-label2">Subject:</span> {confirmSend.subject}
              </div>
              <div className="line-clamp-3 pt-1 text-label2">{confirmSend.body}</div>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => setConfirmSend(null)}
                className="press flex-1 rounded-full bg-fill py-2 text-[13px] font-semibold text-label"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={executeConfirmedSend}
                className="press flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0a84ff] py-2 text-[13px] font-semibold text-white"
              >
                {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                Confirm Send
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
