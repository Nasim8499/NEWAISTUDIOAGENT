import { createFileRoute } from "@tanstack/react-router";
import {
  listSkillFiles,
  upsertSkillFile,
  resetSkillFiles,
  type SkillFile,
} from "@/lib/visa-brain.server";

export const Route = createFileRoute("/api/skills")({
  server: {
    handlers: {
      GET: async () => {
        return Response.json({
          ok: true,
          files: listSkillFiles(),
        });
      },
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as {
            action?: "save" | "reset";
            file?: Partial<SkillFile> & { id?: string; content?: string };
          };
          if (body.action === "reset") {
            return Response.json({ ok: true, files: resetSkillFiles() });
          }
          const f = body.file;
          if (!f || !f.id || typeof f.content !== "string") {
            return Response.json(
              { error: "file.id and file.content are required" },
              { status: 400 },
            );
          }
          const saved = upsertSkillFile({
            id: String(f.id).slice(0, 80),
            path: f.path ? String(f.path).slice(0, 140) : undefined,
            title: f.title ? String(f.title).slice(0, 120) : undefined,
            group: f.group,
            language: f.language,
            content: f.content.slice(0, 120_000),
          });
          return Response.json({ ok: true, file: saved, files: listSkillFiles() });
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Failed to save skill file";
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
