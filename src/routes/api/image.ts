import { createFileRoute } from "@tanstack/react-router";

interface ImageBody {
  prompt?: string;
  imageDataUrl?: string;
}

const ALLOWED_IMAGE_MIME = /^image\/(png|jpe?g|webp|gif)$/i;

export const Route = createFileRoute("/api/image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json().catch(() => ({}))) as ImageBody;
          const prompt = String(body.prompt ?? "").trim().slice(0, 1200);

          if (!prompt) {
            return Response.json(
              { ok: false, error: "Image prompt is required" },
              { status: 400 },
            );
          }

          // Keyless real image generation (fetched server-side for CORS-free display)
          const seed = Math.floor(Math.random() * 999999);
          const remoteUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=768&seed=${seed}&nologo=true`;
          const res = await fetch(remoteUrl, {
            signal: AbortSignal.timeout(25_000),
          });
          if (!res.ok) {
            return Response.json(
              {
                ok: false,
                error: "Image engine busy — please retry in a moment.",
              },
              { status: 502 },
            );
          }
          const rawCt = (res.headers.get("content-type") || "image/jpeg")
            .split(";")[0]
            ?.trim() ?? "image/jpeg";
          const ct = ALLOWED_IMAGE_MIME.test(rawCt) ? rawCt : "image/jpeg";
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.byteLength === 0) {
            return Response.json(
              { ok: false, error: "Image engine returned empty output." },
              { status: 502 },
            );
          }
          return Response.json({
            ok: true,
            url: `data:${ct};base64,${buf.toString("base64")}`,
            prompt,
            mode: "generate",
          });
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Image generation failed";
          return Response.json({ ok: false, error: msg }, { status: 500 });
        }
      },
    },
  },
});
