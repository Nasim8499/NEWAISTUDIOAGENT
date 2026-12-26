import { createFileRoute } from "@tanstack/react-router";
import { runChromiumAction } from "@/lib/chromium.server";

export const Route = createFileRoute("/api/chromium")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const action = (url.searchParams.get("action") || "screenshot") as "status" | "screenshot" | "start";
          const profileId = url.searchParams.get("profileId") || "au";
          const mobile = url.searchParams.get("mobile") === "1" || url.searchParams.get("mobile") === "true";
          const snap = await runChromiumAction({ action, profileId, mobile });
          return Response.json(snap);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Chromium session error";
          return Response.json({ running: false, error: message }, { status: 500 });
        }
      },
      POST: async ({ request }) => {
        try {
          const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
          const action = String(body["action"] || "start") as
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
          const snap = await runChromiumAction({
            action,
            profileId: typeof body["profileId"] === "string" ? body["profileId"] : "au",
            mobile: typeof body["mobile"] === "boolean" ? body["mobile"] : false,
            url: typeof body["url"] === "string" ? body["url"] : undefined,
            query: typeof body["query"] === "string" ? body["query"] : undefined,
            x: typeof body["x"] === "number" ? body["x"] : undefined,
            y: typeof body["y"] === "number" ? body["y"] : undefined,
            text: typeof body["text"] === "string" ? body["text"] : undefined,
            selector: typeof body["selector"] === "string" ? body["selector"] : undefined,
            submit: typeof body["submit"] === "boolean" ? body["submit"] : undefined,
            dy: typeof body["dy"] === "number" ? body["dy"] : undefined,
            key: typeof body["key"] === "string" ? body["key"] : undefined,
          });
          return Response.json(snap);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Chromium action failed";
          return Response.json({ running: false, error: message }, { status: 500 });
        }
      },
    },
  },
});
