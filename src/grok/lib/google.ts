// @ts-nocheck
/**
 * Google Workspace — one-click connect (Google Identity Services) plus real
 * Gmail, Google Docs and Google Drive calls that agents can use as tools.
 *
 * The access token lives on the device only (settings.connectors.google).
 * Tokens last about an hour; the Workspace screen reconnects silently with one tap.
 */

const GIS_SRC = "https://accounts.google.com/gsi/client";

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
];

export interface GoogleSession {
  token: string;
  expiresAt: number;
  email?: string;
  name?: string;
}

let loading: Promise<void> | null = null;

export function loadGoogleScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser only"));
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = GIS_SRC;
    el.async = true;
    el.defer = true;
    el.onload = () => resolve();
    el.onerror = () => { loading = null; reject(new Error("Could not load Google sign-in")); };
    document.head.appendChild(el);
  });
  return loading;
}

async function api<T = any>(url: string, token: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers as Record<string, string> | undefined) },
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    let msg = t;
    try { const j = JSON.parse(t); msg = j?.error?.message ?? j?.error ?? t; } catch { /* keep */ }
    throw new Error(`Google ${r.status}: ${String(msg).slice(0, 160)}`);
  }
  if (r.status === 204) return {} as T;
  return r.json();
}

/** One-tap OAuth token request. Needs an OAuth client id of type "Web application". */
export async function connectGoogle(clientId: string, loginHint?: string): Promise<GoogleSession> {
  const id = (clientId ?? "").trim();
  if (!id) throw new Error("Add your Google OAuth client ID first");
  await loadGoogleScript();
  const g = (window as any).google;
  if (!g?.accounts?.oauth2) throw new Error("Google sign-in is unavailable in this browser");

  return new Promise<GoogleSession>((resolve, reject) => {
    let settled = false;
    const client = g.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: GOOGLE_SCOPES.join(" "),
      login_hint: loginHint || undefined,
      callback: async (resp: any) => {
        if (settled) return;
        settled = true;
        if (resp?.error) { reject(new Error(resp.error_description || resp.error)); return; }
        const session: GoogleSession = { token: resp.access_token, expiresAt: Date.now() + (Number(resp.expires_in || 3600) - 90) * 1000 };
        try {
          const me = await api<any>("https://www.googleapis.com/oauth2/v3/userinfo", session.token);
          session.email = me?.email; session.name = me?.name;
        } catch { /* email is optional */ }
        resolve(session);
      },
      error_callback: (e: any) => { if (!settled) { settled = true; reject(new Error(e?.type === "popup_closed" ? "Sign-in window closed" : e?.type || "Google sign-in failed")); } },
    });
    try { client.requestAccessToken({ prompt: "" }); }
    catch (e: any) { settled = true; reject(new Error(String(e?.message ?? e))); }
  });
}

export function googleAlive(session?: Partial<GoogleSession> | null) {
  return !!(session?.token && (session?.expiresAt ?? 0) > Date.now());
}

export function googleOrigin() {
  return typeof window === "undefined" ? "" : window.location.origin;
}

/* ------------------------------------------------------------------ Gmail */

const b64urlDecode = (data: string) => {
  const bin = atob((data ?? "").replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
};

const b64url = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export async function gmailList(token: string, query = "", max = 8) {
  const q = encodeURIComponent(query);
  const j = await api<any>(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${max}${q ? `&q=${q}` : ""}`, token);
  const ids: string[] = (j?.messages ?? []).map((m: any) => m.id);
  const out = [];
  for (const id of ids) {
    const m = await api<any>(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`, token);
    const h = (name: string) => (m?.payload?.headers ?? []).find((x: any) => x.name.toLowerCase() === name.toLowerCase())?.value ?? "";
    out.push({ id, from: h("From"), subject: h("Subject") || "(no subject)", date: h("Date"), snippet: m?.snippet ?? "" });
  }
  return out;
}

export async function gmailRead(token: string, id: string) {
  const m = await api<any>(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, token);
  const walk = (part: any, acc: string): string => {
    if (!part) return acc;
    if (part.mimeType === "text/plain" && part.body?.data) return acc + b64urlDecode(part.body.data);
    return (part.parts ?? []).reduce((a: string, p: any) => walk(p, a), acc);
  };
  const hdr = (name: string) => (m?.payload?.headers ?? []).find((x: any) => x.name.toLowerCase() === name.toLowerCase())?.value ?? "";
  const text = walk(m?.payload, "") || m?.snippet || "";
  return {
    id: m?.id ?? id,
    threadId: m?.threadId ?? "",
    from: hdr("From"),
    date: hdr("Date"),
    messageId: hdr("Message-ID"),
    subject: hdr("Subject"),
    text,
  };
}

export async function gmailSend(token: string, to: string, subject: string, body: string) {
  const mime = [
    `To: ${to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    body,
  ].join("\r\n");
  const j = await api<any>("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", token, {
    method: "POST",
    body: JSON.stringify({ raw: b64url(mime) }),
  });
  return { id: j?.id, threadId: j?.threadId };
}

export async function gmailReply(
  token: string,
  opts: { to: string; subject: string; body: string; threadId?: string; inReplyTo?: string },
) {
  const subj = /^re:/i.test(opts.subject) ? opts.subject : `Re: ${opts.subject}`;
  const headers = [
    `To: ${opts.to}`,
    `Subject: ${subj}`,
    ...(opts.inReplyTo ? [`In-Reply-To: ${opts.inReplyTo}`, `References: ${opts.inReplyTo}`] : []),
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    opts.body,
  ];
  const j = await api<any>("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", token, {
    method: "POST",
    body: JSON.stringify({ raw: b64url(headers.join("\r\n")), ...(opts.threadId ? { threadId: opts.threadId } : {}) }),
  });
  return { id: j?.id, threadId: j?.threadId };
}

/* ------------------------------------------------------------------ Drive */

const DRIVE_FIELDS = "files(id,name,mimeType,modifiedTime,webViewLink,size)";

export async function driveList(token: string, query = "", max = 12) {
  const q = query ? `&q=${encodeURIComponent(`name contains '${query.replace(/'/g, "")}' and trashed = false`)}` : "&q=trashed%20%3D%20false";
  const j = await api<any>(`https://www.googleapis.com/drive/v3/files?pageSize=${max}&orderBy=modifiedTime%20desc&fields=${encodeURIComponent(DRIVE_FIELDS)}${q}`, token);
  return (j?.files ?? []) as any[];
}

export async function driveUploadText(token: string, name: string, content: string, mimeType = "text/markdown") {
  const boundary = `visahobe${Date.now()}`;
  const body = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify({ name, mimeType }),
    `--${boundary}`,
    `Content-Type: ${mimeType}`,
    "",
    content,
    `--${boundary}--`,
    "",
  ].join("\r\n");
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!r.ok) throw new Error(`Drive ${r.status}: ${String(await r.text()).slice(0, 140)}`);
  return r.json();
}

/* ------------------------------------------------------------------- Docs */

export async function docsCreate(token: string, title: string, content = "") {
  const doc = await api<any>("https://docs.googleapis.com/v1/documents", token, { method: "POST", body: JSON.stringify({ title }) });
  const documentId = doc?.documentId;
  if (content.trim()) {
    await api(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, token, {
      method: "POST",
      body: JSON.stringify({ requests: [{ insertText: { location: { index: 1 }, text: content } }] }),
    });
  }
  return { documentId, url: `https://docs.google.com/document/d/${documentId}/edit` };
}

export async function docsAppend(token: string, documentId: string, content: string) {
  const doc = await api<any>(`https://docs.googleapis.com/v1/documents/${documentId}`, token);
  const end = doc?.body?.content?.slice(-1)?.[0]?.endIndex ?? 2;
  await api(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, token, {
    method: "POST",
    body: JSON.stringify({ requests: [{ insertText: { location: { index: Math.max(1, end - 1) }, text: content } }] }),
  });
  return { documentId, url: `https://docs.google.com/document/d/${documentId}/edit` };
}

/* ------------------------------------------------------- agent tool router */

/** One entry point for the `google` agent tool. */
export async function googleAction(token: string, a: any): Promise<string> {
  const action = String(a?.action ?? "").toLowerCase();
  switch (action) {
    case "gmail_search": {
      const list = await gmailList(token, String(a.query ?? ""), Number(a.max ?? 8));
      return list.map((m, i) => `${i + 1}. ${m.subject}\n   From: ${m.from} · ${m.date}\n   ${m.snippet}\n   id: ${m.id}`).join("\n\n") || "No messages found";
    }
    case "gmail_read": {
      const m = await gmailRead(token, String(a.id));
      return `Subject: ${m.subject}\n\n${m.text.slice(0, 6000)}`;
    }
    case "gmail_send": {
      const r = await gmailSend(token, String(a.to), String(a.subject || "VisaHOBe"), String(a.body ?? ""));
      return `Email sent to ${a.to} (id ${r.id}).`;
    }
    case "drive_list":
    case "drive_search": {
      const files = await driveList(token, String(a.query ?? ""), Number(a.max ?? 12));
      return files.map((f, i) => `${i + 1}. ${f.name} · ${f.mimeType} · ${f.modifiedTime}\n   ${f.webViewLink}`).join("\n") || "No files found";
    }
    case "drive_upload": {
      const f = await driveUploadText(token, String(a.name || "VisaHOBe-note.md"), String(a.content ?? ""));
      return `Uploaded "${f.name}" to Drive · ${f.webViewLink}`;
    }
    case "doc_create": {
      const d = await docsCreate(token, String(a.title || "VisaHOBe Document"), String(a.content ?? ""));
      return `Google Doc created · ${d.url}`;
    }
    case "doc_append": {
      const d = await docsAppend(token, String(a.documentId), String(a.content ?? ""));
      return `Appended to the document · ${d.url}`;
    }
    default:
      throw new Error(`Unknown google action "${action}". Use gmail_search, gmail_read, gmail_send, drive_list, drive_upload, doc_create or doc_append.`);
  }
}
