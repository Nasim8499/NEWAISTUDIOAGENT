// @ts-nocheck
/** Skill catalogue — every skill is a real tool an existing agent can use. */

export interface Skill {
  id: string; name: string; group: "Browser" | "Data" | "Documents" | "Interactive" | "Audio" | "Media";
  blurb: string; tool: string | null; glyph: string; color: string; needsGemini?: boolean;
}

export const SKILLS: Skill[] = [
  { id: "browser", name: "Browser", group: "Browser", blurb: "Control a real browser: click, type, scroll and screenshot.", tool: "browse", glyph: "BR", color: "#007aff" },
  { id: "tables", name: "Data tables", group: "Data", blurb: "Create, update and query structured tables for research and tracking.", tool: "table", glyph: "TB", color: "#34c759" },
  { id: "documents", name: "Documents", group: "Documents", blurb: "Persistent documents scoped to a thread, a project or globally.", tool: "document", glyph: "DC", color: "#ff9500" },
  { id: "webpages", name: "Webpages", group: "Interactive", blurb: "Generate a styled, responsive webpage and open it instantly.", tool: "webpage", glyph: "WP", color: "#5e5ce6" },
  { id: "slides", name: "Slides", group: "Interactive", blurb: "Build a keyboard-navigable slide deck from an outline.", tool: "slides", glyph: "SL", color: "#bf5af2" },
  { id: "hyperapps", name: "HyperApps", group: "Interactive", blurb: "Interactive app with custom UI and persistent local state.", tool: "hyperapp", glyph: "HA", color: "#ff375f" },
  { id: "tts", name: "Audio", group: "Audio", blurb: "Gemini TTS: one voice or a multi-speaker dialogue.", tool: "tts", glyph: "AU", color: "#af52de", needsGemini: true },
  { id: "transcribe", name: "Transcribe", group: "Audio", blurb: "Transcribe audio with speaker labels and timestamps.", tool: "transcribe", glyph: "TR", color: "#00c7be", needsGemini: true },
  { id: "images", name: "Images", group: "Media", blurb: "Generate and edit images with Gemini image models.", tool: "image", glyph: "IM", color: "#ff2d55", needsGemini: true },
];

export const SKILL_TOOLS = SKILLS.map((s) => s.tool).filter(Boolean) as string[];

export function skillsForTools(tools: string[] = []) {
  return SKILLS.filter((s) => s.tool && tools.includes(s.tool));
}
