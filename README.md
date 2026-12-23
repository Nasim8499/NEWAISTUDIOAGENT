# N Space · AI Agents

Multi-agent AI workspace for **VisaHOBe Pte. Ltd.** — a visa agency cockpit where every agent can
research, browse a real Chromium computer, draft documents, and commit code to GitHub.

Built with TypeScript + React 19 + TanStack Start/Router + Vite + Tailwind 4, hosted on Lovable
(Lovable Cloud / Supabase). The visual system is unchanged: Apple-style liquid glass, `#007aff`
accent, light and dark variables in `src/styles.css`.

## What the app does

| Area | Capability |
| --- | --- |
| Agents | OpenAI, Gemini, Mistral, DeepSeek and **Base44 Superagent** as providers; visa, legal, PDF, research, app-builder and browser agents out of the box |
| Live computer | Every agent can drive a real Playwright Chromium window (`browse`, `click`, `type`); the screen streams into the Computer panel, full-screen on phones |
| Profile hub | Sidebar → Profile: identity, **21 connectors**, GitHub repository workspace, per-provider model discovery, voice settings |
| GitHub | Personal access token → list/search repositories → browse files → edit + commit → or hand a task to an agent and review the proposed file before committing |
| Voice | Perplexity-style dictation: speak Bangla, get clean Bangla text with automatic `।` punctuation, plus voice commands (“…পাঠাও” sends, “মুছো” clears) |
| Research | Exa AI neural search feeds the `search` tool with citable page text; falls back to DuckDuckGo/Wikipedia |
| Brain | Built-in knowledge (visa, legal, PDF, harness, Base44, browser/Playwright, TypeScript playbook) plus per-agent memory |
| Messaging | WhatsApp Cloud API, Telegram bot, Slack webhook — used as delivery routes for finished tasks |
| Plugins & MCP | Profile → Plugins: click-to-copy MCP bridge config, any MCP server or HTTPS endpoint, live handshake test. |
| Cloud & local | Cloudflare Worker bridge (CORS proxy + `/mcp` JSON-RPC) deployed from the app; local Playwright first, cloud as fallback. |
| PWA | Installable, offline shell, iOS 26 liquid-glass styling, safe-area aware, reduced-motion friendly |

## Connectors (Profile → Connectors)

GitHub · Google Gemini · OpenAI · DeepSeek · Mistral · Base44 Superagent · OpenRouter · Groq ·
Exa AI · Firecrawl · Telegram · Slack · WhatsApp Cloud · Notion · Supabase · Google Workspace ·
Resend · Vercel · Stripe · Playwright server.

Each connector stores credentials on the device only, and has **Save & test** which calls the
provider's own API. Providers that block browser CORS report it explicitly and can be routed through
the local Playwright proxy server (Settings → Server URL + proxy toggle).

## Models

`PROVIDERS[provider].models` is the curated list (Gemini includes 3.7/3.8 Flash, Gemini 4 agentic and
the 2.5 family). **Profile → AI models → Models** asks the provider which model ids the key can
actually reach (`/v1/models`, Gemini `v1beta/models`) and caches them in `settings.models`, so new
releases appear without a code change. Agent editor offers curated + discovered ids + a custom id.

## Local Playwright computer (optional, for real clicks)

```bash
npm run build
npx playwright install chromium
node server/index.mjs   # http://localhost:8787
```

Without the server the app still browses (reader + screenshot preview). With it, agents can click,
scroll and type on the real page, and you can take over from the Computer panel.

## Development

```bash
npm install
npm run dev
npm run build
npm run test
```

## Repo workflow

Lovable syncs this branch. Keep it green, commit one logical change at a time, and never force-push
published history. Publishing/deploying is done from the Lovable editor.
