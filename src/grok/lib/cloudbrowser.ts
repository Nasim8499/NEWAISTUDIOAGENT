// @ts-nocheck
/** Free cloud browser: Browserless free tier (or self-hosted) — click, type and screenshot a real Chromium with no local server. */

export type CloudStep = { op: "goto" | "type" | "click" | "clickText" | "typeText" | "press" | "wait" | "waitFor"; url?: string; selector?: string; text?: string; key?: string; ms?: number };
export interface CloudCfg { provider: string; endpoint: string; token: string; ready?: boolean }

export const CLOUD_DEFAULT = "https://production-sfo.browserless.io";
export const cloudCfg = (settings: any): CloudCfg => {
  const c = settings?.cloudbrowser ?? {};
  return { provider: c.provider || "browserless", endpoint: (c.endpoint || CLOUD_DEFAULT).replace(/\/$/, ""), token: c.token || "" };
};
export const cloudReady = (settings: any) => { const c = cloudCfg(settings); return !!c.token && /^https:\/\//.test(c.endpoint); };

const script = (steps: CloudStep[]) => `
module.exports = async ({ page }) => {
  const steps = ${JSON.stringify(steps)};
  const log = [];
  for (const s of steps) {
    try {
      if (s.op === "goto") { await page.goto(s.url, { waitUntil: "domcontentloaded", timeout: 45000 }); log.push("opened " + s.url); }
      else if (s.op === "type") { await page.waitForSelector(s.selector, { timeout: 8000 }); await page.click(s.selector).catch(() => {}); await page.type(s.selector, s.text || "", { delay: 10 }); log.push("typed " + s.selector); }
      else if (s.op === "click") { await page.waitForSelector(s.selector, { timeout: 8000 }); await page.click(s.selector); log.push("clicked " + s.selector); }
      else if (s.op === "clickText") {
        const hit = await page.evaluate((t) => {
          const els = Array.from(document.querySelectorAll("button,a,[role=button],input[type=submit],label,li"));
          const el = els.find((e) => ((e.textContent || "") + " " + (e.value || "")).trim().toLowerCase().includes(String(t).toLowerCase()));
          if (!el) return false; el.scrollIntoView({ block: "center" }); el.click(); return true;
        }, s.text || "");
        log.push(hit ? "clicked " + s.text : "no match " + s.text);
      }
      else if (s.op === "typeText") {
        const ok = await page.evaluate((t, v) => {
          const inputs = Array.from(document.querySelectorAll("input,textarea"));
          const el = inputs.find((e) => (((e.getAttribute("placeholder") || "") + " " + (e.getAttribute("name") || "") + " " + (e.getAttribute("aria-label") || "") + " " + (e.id || "") + " " + (e.type || "")).toLowerCase()).includes(String(t).toLowerCase()));
          if (!el) return false; el.focus(); el.value = v;
          el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }, s.selector || "", s.text || "");
        log.push(ok ? "typed " + (s.selector || "") : "no field " + (s.selector || ""));
      }
      else if (s.op === "press") { await page.keyboard.press(s.key || "Enter"); log.push("pressed " + (s.key || "Enter")); }
      else if (s.op === "wait") { await new Promise((r) => setTimeout(r, s.ms || 1500)); }
      else if (s.op === "waitFor") { await page.waitForSelector(s.selector, { timeout: s.ms || 12000 }); log.push("ready " + s.selector); }
    } catch (e) { log.push("skipped " + s.op + " " + (s.selector || "") + ": " + String(e.message || e).slice(0, 90)); }
  }
  let shot = "";
  try { shot = await page.screenshot({ encoding: "base64", fullPage: false }); } catch {}
  return { data: { url: page.url(), title: await page.title().catch(() => ""), log, screenshot: shot }, type: "application/json" };
};
`;

async function call(cfg: CloudCfg, path: string, body: any, kind = "application/json") {
  if (!cfg.token) throw new Error("Add a Browserless token in Profile → Plugins → Cloud browser");
  const r = await fetch(cfg.endpoint + path + "?token=" + encodeURIComponent(cfg.token), {
    method: "POST",
    headers: { "Content-Type": kind },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  if (!r.ok) throw new Error((await r.text().catch(() => "")).slice(0, 160) || r.statusText);
  return r;
}

/** Run a step list in the cloud Chromium; returns log, final URL and a base64 screenshot. */
export async function cloudRun(cfg: CloudCfg, steps: CloudStep[]) {
  const r = await call(cfg, "/function", script(steps), "application/javascript");
  const j = await r.json().catch(() => ({}));
  const d = j?.data ?? j ?? {};
  return { url: d.url || "", title: d.title || "", log: Array.isArray(d.log) ? d.log : [], screenshot: d.screenshot || "" };
}

/** One-shot screenshot of any URL (used when no local browser is running). */
export async function cloudShot(cfg: CloudCfg, url: string, fullPage = false): Promise<string> {
  const r = await call(cfg, "/screenshot", { url, options: { fullPage }, gotoOptions: { waitUntil: "domcontentloaded" } });
  const buf = new Uint8Array(await r.arrayBuffer());
  let s = ""; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
  return "data:image/jpeg;base64," + btoa(s);
}

export async function testCloud(cfg: CloudCfg) {
  const out = await cloudRun(cfg, [{ op: "goto", url: "https://example.com" }, { op: "wait", ms: 500 }]);
  return out.title || out.url || "cloud browser replied";
}

/** Best-effort fill of a visa portal: generic passport-style selectors, never submits or pays. */
export function visaSteps(url: string, f: { name: string; passport: string; dob: string; nationality: string; phone: string; email: string }) {
  const [first, ...rest] = String(f.name || "").trim().split(/\s+/);
  const last = rest.join(" ");
  const steps: CloudStep[] = [
    { op: "goto", url },
    { op: "wait", ms: 2500 },
    { op: "type", selector: 'input[name*="surname" i], input[id*="surname" i], input[name*="family" i], input[name*="last" i]', text: last || first || "" },
    { op: "type", selector: 'input[name*="given" i], input[name*="first" i], input[id*="given" i]', text: first || "" },
    { op: "type", selector: 'input[name*="passport" i], input[id*="passport" i], input[name*="document" i]', text: f.passport },
    { op: "type", selector: 'input[name*="birth" i], input[id*="dob" i], input[type="date"]', text: f.dob },
    { op: "type", selector: 'input[name*="nation" i], input[id*="nation" i], input[name*="citizen" i]', text: f.nationality },
    { op: "type", selector: 'input[type="email"], input[name*="email" i]', text: f.email },
    { op: "type", selector: 'input[type="tel"], input[name*="phone" i], input[name*="mobile" i]', text: f.phone },
    { op: "wait", ms: 800 },
  ];
  return steps;
}
