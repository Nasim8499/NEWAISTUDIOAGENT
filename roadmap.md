# Roadmap

- [ ] Preserve the existing visual theme while polishing mobile Browser view, cloud-browser setup, Gemini defaults, and Profile MCP setup.

- [x] English-only new screens with the existing animated Apple-style liquid glass
- [x] Profile hub with 21 connectors and live "Save & test" checks
- [x] GitHub connector: token → repo picker → file browser → edit/commit → agent task proposals
- [x] Gemini model catalogue (3.7/3.8 Flash, Gemini 4 agentic) + live model discovery for every provider
- [x] Exa AI research wired into the search tool
- [x] Base44 Superagent as a first-class provider (API key + agent id)
- [x] Perplexity-style Bangla voice dictation with automatic punctuation
- [x] Full-screen live Playwright computer on phones, side panel on desktop
- [x] Every agent gets browse/click/type plus the TypeScript & Playwright playbook in the Brain
- [x] PWA completeness: manifest shortcuts, iOS 26 status bar, offline shell, reduced motion
- [ ] Ten country desks with flags and visa knowledge
- [ ] Case dashboard, private uploads, weekly task progress
- [ ] Email notification when an agent finishes a task
- [ ] Google OAuth (Gmail/Calendar/Drive) via a server callback

## Next update — longer plan

### 1. Channels that actually deliver (done in this build)
- Telegram: bot token → `getMe`, auto chat-id discovery from `getUpdates`, test send, routed delivery.
- WhatsApp: Cloud API token + phone-number id verification, test send, 24h-window warning.
- iMessage: Apple Shortcut webhook for automation, `sms:` deep link with the message prefilled otherwise.
- One routing switch (`Auto / Telegram / WhatsApp / iMessage`) shared by every agent result and the PDF tool.

### 2. Visa live application (done in this build)
- Ten destination portals (UK, Schengen, US DS-160, Canada, Australia, UAE, Saudi, India, Malaysia, Thailand).
- Applicant sheet (name, passport, DOB, nationality, phone, email, travel window) becomes an agent prompt.
- Agent opens the portal in the full-screen computer, types field by field with live screenshots, and stops before payment.
- Local Playwright server for typing; cloud bridge for previews when the laptop is closed.

### 3. Base44 Superagent in the profile (done in this build)
- API key + agent id + base URL stored per device, connection test, selectable as a provider for any bot.
- Agent id can be overridden per bot so several Base44 agents can sit side by side.

### 4. Next: reliability and depth
- Persist channel delivery receipts and retry failed sends with a backoff, visible in Activity.
- Telegram inline buttons for approve/deny so approvals work from the phone.
- WhatsApp template messages for anything outside the 24h window.
- Visa document vault: attach passport scans to a case, auto-fill from the OCR text, keep a per-applicant timeline.
- MCP tool parity: expose `visa_case`, `send_message` and `pdf_generate` through the bridge worker.
- Offline queue for chat sends while the PWA has no network.
