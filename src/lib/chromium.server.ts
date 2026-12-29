import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";

export interface ChromiumSnapshot {
  running: boolean;
  url: string;
  title: string;
  screenshot: string; // data:image/jpeg;base64,...
  text?: string | undefined;
  profileId: string;
  mobile: boolean;
  viewport: { width: number; height: number };
}

const VIEWPORT_DESKTOP = { width: 1280, height: 800 };
const VIEWPORT_MOBILE = { width: 412, height: 892 };
const UA_DESKTOP =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const UA_MOBILE =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const DEFAULT_HOME = "https://www.google.com";

function findChromiumExecutable(): string | undefined {
  const candidates = [
    "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const baseDir = "/ms-playwright";
  if (fs.existsSync(baseDir)) {
    for (const entry of fs.readdirSync(baseDir)) {
      const p1 = path.join(baseDir, entry, "chrome-headless-shell-linux64", "chrome-headless-shell");
      const p2 = path.join(baseDir, entry, "chrome-linux", "chrome");
      const p3 = path.join(baseDir, entry, "chrome-linux64", "chrome");
      if (fs.existsSync(p1)) return p1;
      if (fs.existsSync(p2)) return p2;
      if (fs.existsSync(p3)) return p3;
    }
  }
  return undefined;
}

function isSafeHttpUrl(raw: string): string {
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/+/, "")}`;
  const parsed = new URL(candidate);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are allowed");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "169.254.169.254" ||
    host === "metadata.google.internal" ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1"
  ) {
    throw new Error("Blocked internal host");
  }
  return parsed.toString();
}

interface SessionState {
  context: BrowserContext;
  page: Page;
  mobile: boolean;
  lastUsed: number;
}

const g = globalThis as unknown as {
  __visaChromium?: {
    browser: Browser | null;
    launching: Promise<Browser> | null;
    sessions: Map<string, SessionState>;
    busy: Map<string, Promise<unknown>>;
  };
};

if (!g.__visaChromium) {
  g.__visaChromium = {
    browser: null,
    launching: null,
    sessions: new Map(),
    busy: new Map(),
  };
}

const store = g.__visaChromium;

async function getBrowser(): Promise<Browser> {
  if (store.browser && store.browser.isConnected()) {
    return store.browser;
  }
  if (store.launching) return store.launching;

  // Hosted remote Chromium (Browserless / Steel / self-hosted): on an edge or
  // published runtime there is no local Chromium binary, so connect over CDP.
  const remoteWs = process.env["REMOTE_BROWSER_WS_URL"];
  if (remoteWs) {
    store.launching = chromium
      .connectOverCDP(remoteWs)
      .then((b) => {
        store.browser = b;
        store.launching = null;
        b.on("disconnected", () => {
          store.browser = null;
          store.sessions.clear();
        });
        return b;
      })
      .catch((err) => {
        store.launching = null;
        throw err;
      });
    return store.launching;
  }

  const executablePath = findChromiumExecutable();
  store.launching = chromium
    .launch({
      ...(executablePath ? { executablePath } : {}),
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--disable-blink-features=AutomationControlled",
      ],
    })
    .then((b) => {
      store.browser = b;
      store.launching = null;
      b.on("disconnected", () => {
        store.browser = null;
        store.sessions.clear();
      });
      return b;
    })
    .catch((err) => {
      store.launching = null;
      throw err;
    });

  return store.launching;
}

async function getSession(profileId = "au", mobile = false): Promise<SessionState> {
  const safeId = (profileId || "au").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "au";
  const key = `${safeId}:${mobile ? "m" : "d"}`;
  const existing = store.sessions.get(key);
  if (existing && !existing.page.isClosed()) {
    existing.lastUsed = Date.now();
    return existing;
  }

  const browser = await getBrowser();
  const vp = mobile ? VIEWPORT_MOBILE : VIEWPORT_DESKTOP;
  const context = await browser.newContext({
    viewport: vp,
    userAgent: mobile ? UA_MOBILE : UA_DESKTOP,
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const state: SessionState = { context, page, mobile, lastUsed: Date.now() };
  store.sessions.set(key, state);
  return state;
}

async function capture(page: Page, profileId: string, mobile: boolean, includeText = false): Promise<ChromiumSnapshot> {
  let buf: Buffer;
  try {
    buf = await page.screenshot({ type: "jpeg", quality: 72, timeout: 10000 });
  } catch {
    await page.waitForTimeout(250);
    buf = await page.screenshot({ type: "jpeg", quality: 65, timeout: 10000 });
  }
  const url = page.url();
  const title = await page.title().catch(() => "");
  let text: string | undefined;
  if (includeText) {
    text = await page
      .evaluate(() => (document.body?.innerText || "").replace(/\n{3,}/g, "\n\n").slice(0, 9000))
      .catch(() => "");
  }
  return {
    running: true,
    url,
    title,
    screenshot: `data:image/jpeg;base64,${buf.toString("base64")}`,
    ...(includeText ? { text } : {}),
    profileId,
    mobile,
    viewport: mobile ? VIEWPORT_MOBILE : VIEWPORT_DESKTOP,
  };
}

export async function runChromiumAction(params: {
  action:
    | "start"
    | "status"
    | "screenshot"
    | "goto"
    | "search"
    | "click"
    | "type"
    | "scroll"
    | "back"
    | "forward"
    | "reload"
    | "key";
  profileId?: string | undefined;
  mobile?: boolean | undefined;
  url?: string | undefined;
  query?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  text?: string | undefined;
  selector?: string | undefined;
  submit?: boolean | undefined;
  dy?: number | undefined;
  key?: string | undefined;
}): Promise<ChromiumSnapshot> {
  const profileId = (params.profileId || "au").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "au";
  const mobile = Boolean(params.mobile);
  const vp = mobile ? VIEWPORT_MOBILE : VIEWPORT_DESKTOP;
  const busyKey = `${profileId}:${mobile ? "m" : "d"}`;
  const prev = store.busy.get(busyKey) ?? Promise.resolve();

  const task = prev
    .catch(() => {})
    .then(async (): Promise<ChromiumSnapshot> => {
      const { page } = await getSession(profileId, mobile);

      switch (params.action) {
        case "start":
        case "status": {
          if (page.url() === "about:blank") {
            const target = params.url ? isSafeHttpUrl(params.url) : DEFAULT_HOME;
            await page.goto(target, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
            await page.waitForTimeout(500);
          }
          return capture(page, profileId, mobile, false);
        }
        case "screenshot": {
          if (page.url() === "about:blank") {
            await page.goto(DEFAULT_HOME, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
          }
          return capture(page, profileId, mobile, false);
        }
        case "goto": {
          const target = isSafeHttpUrl(params.url || DEFAULT_HOME);
          await page.goto(target, { waitUntil: "domcontentloaded", timeout: 22000 });
          await page.waitForTimeout(600);
          const t = await page.title().catch(() => "");
          if (/^(access denied|403 forbidden|just a moment|attention required|request blocked)/i.test(t.trim())) {
            const host = new URL(target).hostname.replace(/^www\./, "");
            const pathTerms = new URL(target).pathname.replace(/[/_-]+/g, " ").trim();
            const q = `site:${host} ${pathTerms || "visa"}`.trim();
            await page.goto(`https://www.google.com/search?q=${encodeURIComponent(q)}`, {
              waitUntil: "domcontentloaded",
              timeout: 22000,
            });
            await page.waitForTimeout(800);
          }
          return capture(page, profileId, mobile, true);
        }
        case "search": {
          const q = (params.query || "").trim();
          const url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
          await page.goto(url, { waitUntil: "domcontentloaded", timeout: 22000 });
          await page.waitForTimeout(1000);
          return capture(page, profileId, mobile, true);
        }
        case "click": {
          if (typeof params.x === "number" && typeof params.y === "number") {
            const px = Math.max(0, Math.min(vp.width - 1, Math.round(params.x * vp.width)));
            const py = Math.max(0, Math.min(vp.height - 1, Math.round(params.y * vp.height)));
            await page.mouse.click(px, py);
            await page.waitForTimeout(650);
          } else if (params.text) {
            const targetText = params.text.trim();
            const loc = page.getByText(targetText, { exact: false }).first();
            await loc.click({ timeout: 6000 });
            await page.waitForTimeout(650);
          } else if (params.selector) {
            await page.locator(params.selector).first().click({ timeout: 6000 });
            await page.waitForTimeout(650);
          }
          return capture(page, profileId, mobile, true);
        }
        case "type": {
          const val = String(params.text ?? "");
          if (params.selector) {
            const sel = params.selector.trim();
            const locator =
              /^[#.[]|^(input|textarea|button|select)/i.test(sel)
                ? page.locator(sel).first()
                : page
                    .locator(
                      `input[placeholder*="${sel}" i], textarea[placeholder*="${sel}" i], input[name*="${sel}" i], input[aria-label*="${sel}" i], input[type="search"], input[type="text"], textarea`,
                    )
                    .first();
            await locator.click({ timeout: 5000 }).catch(() => {});
            await locator.fill(val).catch(async () => {
              await page.keyboard.type(val, { delay: 18 });
            });
          } else {
            await page.keyboard.type(val, { delay: 18 });
          }
          if (params.submit) {
            await page.keyboard.press("Enter");
            await page.waitForTimeout(1000);
          } else {
            await page.waitForTimeout(250);
          }
          return capture(page, profileId, mobile, true);
        }
        case "scroll": {
          const dy = typeof params.dy === "number" ? params.dy : 500;
          await page.mouse.wheel(0, dy);
          await page.waitForTimeout(300);
          return capture(page, profileId, mobile, false);
        }
        case "back": {
          await page.goBack({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
          await page.waitForTimeout(350);
          return capture(page, profileId, mobile, false);
        }
        case "forward": {
          await page.goForward({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
          await page.waitForTimeout(350);
          return capture(page, profileId, mobile, false);
        }
        case "reload": {
          await page.reload({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
          await page.waitForTimeout(450);
          return capture(page, profileId, mobile, false);
        }
        case "key": {
          if (params.key) {
            await page.keyboard.press(params.key);
            await page.waitForTimeout(350);
          }
          return capture(page, profileId, mobile, false);
        }
        default:
          return capture(page, profileId, mobile, false);
      }
    });

  store.busy.set(busyKey, task);
  try {
    return await task;
  } finally {
    if (store.busy.get(busyKey) === task) {
      store.busy.delete(busyKey);
    }
  }
}
