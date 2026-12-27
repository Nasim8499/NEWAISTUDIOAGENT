import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        return Response.json({
          ok: true,
          gemini: Boolean(process.env["GEMINI_API_KEY"]),
          deepseek: true,
          deepseekKey: Boolean(process.env["DEEPSEEK_API_KEY"]),
          opencode: Boolean(process.env["OPENCODE_API_KEY"]),
          openrouter: Boolean(process.env["OPENROUTER_API_KEY"]),
          runCloud: Boolean(process.env["RUN_CLOUD_API_URL"]),
          runCloudKey: Boolean(process.env["RUN_CLOUD_API_KEY"]),
          freeFallback: true,
          chromium: true,
        });
      },
    },
  },
});
