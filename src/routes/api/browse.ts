import { createFileRoute } from "@tanstack/react-router";

function isSafeHttpUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const h = parsed.hostname.toLowerCase();
    // Block localhost/private ranges for SSRF safety
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "::1" ||
      h === "0.0.0.0" ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/browse")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { url?: string };
          const target = isSafeHttpUrl(String(body.url ?? "").trim());
          if (!target) {
            return Response.json(
              { error: "Please provide a valid public http(s) URL" },
              { status: 400 },
            );
          }

          const url = target.toString();

          // Optional Run Cloud browser runner if key configured
          const runCloudUrl = process.env["RUN_CLOUD_API_URL"];
          const runCloudKey = process.env["RUN_CLOUD_API_KEY"];
          if (runCloudUrl && runCloudKey) {
            try {
              const rc = await fetch(
                `${runCloudUrl.replace(/\/$/, "")}/v1/browse`,
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${runCloudKey}`,
                  },
                  body: JSON.stringify({ url }),
                  signal: AbortSignal.timeout(12000),
                },
              );
              if (rc.ok) {
                const j = (await rc.json()) as {
                  title?: string;
                  text?: string;
                  screenshot?: string;
                  url?: string;
                };
                return Response.json({
                  url: j.url || url,
                  title: j.title || target.hostname,
                  text: String(j.text ?? "").slice(0, 14000),
                  screenshot:
                    j.screenshot ||
                    `https://image.thum.io/get/width/1280/crop/860/noanimate/${url}`,
                  mode: "cloud-runner",
                });
              }
            } catch {
              // fall back to reader below
            }
          }

          // Free reader fallback via Jina Reader
          const r = await fetch(`https://r.jina.ai/${url}`, {
            headers: { Accept: "text/plain" },
            signal: AbortSignal.timeout(10000),
          });
          if (!r.ok) {
            return Response.json(
              { error: `Could not read page (${r.status})` },
              { status: 502 },
            );
          }
          const text = await r.text();
          const title =
            text.match(/^Title:\s*(.*)$/m)?.[1]?.trim() || target.hostname;
          return Response.json({
            url,
            title,
            text: text.slice(0, 14000),
            screenshot: `https://image.thum.io/get/width/1280/crop/860/noanimate/${url}`,
            mode: "cloud-reader",
          });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Browse failed";
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
