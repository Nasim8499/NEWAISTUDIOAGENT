# N Space → Personal Work OS · verified capability report and milestone plan

Status: planning only. Nothing in this document is implemented yet.
Verified on 2026-11-20 in the build sandbox against the real repo (`Nasim8499/nnnspacegrok`) and live services.

## 1. What the environment can actually do today

| Capability | Verified result | Consequence |
| --- | --- | --- |
| Chromium binary | `/usr/bin/google-chrome` = Google Chrome 154.0.8037.57 | A real Chromium exists, so Playwright can drive it with `executablePath` instead of downloading browsers. |
| Playwright package in repo | not installed (`no playwright-core`) | `playwright-core` must be added to the server package before server-side automation works. |
| Playwright browser cache | only `cli-update-check.json` + `daemon`, no `chromium-*` build | Do not rely on `playwright install`; use the system Chrome path. |
| Node | v24.22.1 | Modern Node, ESM + `ws` + CDP are fine. |
| App hosting | Lovable → static PWA (Nitro/Cloudflare output) | Static hosting cannot run Playwright or hold a live CDP socket. A separate runtime is required. |
| Existing browser path | `browse` (screenshot via thum.io), `click`/`type` via optional local server, Browserless `/function` cloud fallback | Works today, but it is not live-streamed and not a persistent session. |
| OpenRouter public catalogue | 479 models, 13 with a `:free` suffix (e.g. `inclusionai/ling-3.2-flash:free`, `google/gemma-4-31b-it:free`, `nvidia/nemotron-3.5-super-vl:free`) | A genuinely free gateway exists for research/summaries, but free models are rate-limited and not guaranteed. |
| Browser Use (open source) | `browser-use/browser-use`, MIT, 121,498 stars, latest release 1.0.6, Python | Free to self-host; it is a Python agent that itself needs a Chromium. It is not a hosted free API. |
| Gemini models | Discovery already implemented (`discoverModels` → `/v1beta/models` with the user's key) | Every model the user's paid key can reach is selectable, including future versions. Free tier exists but is rate-limited; paid tier is what the user wants. |
| Real-time voice | Not implemented. Needs a streaming speech model (OpenAI Realtime / Gemini Live) plus an audio pipeline | Must be a separate milestone; browser SpeechRecognition alone is not a real-time conversation. |
| MCP bridge | Implemented (`/mcp` JSON-RPC in the Cloudflare Worker, token-gated, `nspace_chat`/`exa_search`/`nspace_fetch`) | Keep as the integration surface; extend tools per milestone. |

## 2. The one architectural decision that blocks milestones 3-6

A live, streamed, isolated Chromium cannot live in a static Lovable bundle. Three real options:

1. **Local runtime (free)** — ship `server/` in this repo: Node + `playwright-core` + system Chrome + WebSocket CDP screencast + profile isolation. User runs `npm run server`. Zero cost, full control, needs the user's machine awake.
2. **Cloudflare Browser Rendering (paid Workers)** — Puppeteer on Cloudflare, screenshots and actions via Worker. No local machine needed; requires a Workers **paid** plan (Browser Rendering is not on the free plan).
3. **Container host (Fly.io / Railway / Render)** — run the same `server/` container; free tiers are small but exist. Live streaming over WebSocket works.

Recommendation: build the `server/` once, then it runs locally (free) or on any container host unchanged; keep the Browserless cloud path as the no-server fallback.

## 3. Milestones

### M0 — Capability truth (this document)
Verified matrix above, no fake claims. **Done.**

### M1 — Server runtime + live streamed browser
`server/` with: `playwright-core` bound to system Chrome, one persistent context per profile id, CDP screencast (`Page.startScreencast`) over WebSocket to the app, input injection (click/type/scroll/navigate), `/health`, `/profiles`, `/session/:id/*`.
Acceptance: app Computer view shows continuous frames (<250 ms latency on LAN), clicks from the UI land in the real page, no iframes.

### M2 — Autonomous browser agent with approvals
Agent loop on top of M1 (plan → act → verify), per-action approval gate for payments/submits, replay log with step screenshots, resume after failure.
Acceptance: a full form fill on a test site completes with 0 manual steps, and a blocked action waits for approval instead of guessing.

### M3 — Work OS shell: auth, workspaces, 23-section sidebar
Workspaces (personal/agency), section registry so every sidebar item resolves to a real screen (no dead links), empty states that explain the next action, command palette.
Acceptance: every one of the 23 sections renders real content or an explicit "needs setup" state with the setup link.

### M4 — Data surfaces
Files (upload, preview, signed links), App hub (artifact library), Automation (schedules + runs), Knowledge (docs with scopes), Integrations (connector health), Notifications (rules + inbox).
Acceptance: create → read → update → delete round trip per surface, persisted across reload.

### M5 — Verified model registry + real-time voice
Registry that only lists models proven reachable by the user's key (live probe, cached), tier labels (paid/free), plus a real-time voice channel (Gemini Live or OpenAI Realtime) on the existing call button position.
Acceptance: a model marked available answers once; a model marked unavailable never appears; voice round trip under 1.5 s.

### M6 — Quality gate
Dark mode parity, reduced-motion, keyboard and screen-reader pass, Playwright e2e for the core flows, docs, and a release checklist.
Acceptance: `bun run build`, `bun run test`, `bun run e2e` all green; every section re-checked once more.

## 4. Honest constraints to keep in the UI copy

- Free gateways are rate-limited and can disappear; never promise unlimited free usage.
- Cloudflare Browser Rendering needs a paid Workers plan; the free tier cannot run Chromium.
- Browser Use open source is free but needs a Chromium host and its own model key; it is not a free hosted API.
- A static PWA cannot host the streamed browser; the server is a separate process by design.
