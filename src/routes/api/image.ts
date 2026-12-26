import { createFileRoute } from "@tanstack/react-router";
import { getGeminiClient } from "@/lib/gemini.server";

interface ImageBody {
  prompt?: string;
  imageDataUrl?: string;
}

export const Route = createFileRoute("/api/image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json().catch(() => ({}))) as ImageBody;
          const prompt = String(body.prompt ?? "").trim().slice(0, 1200);
          const imageDataUrl =
            typeof body.imageDataUrl === "string" &&
            body.imageDataUrl.startsWith("data:image/")
              ? body.imageDataUrl
              : "";

          if (!prompt) {
            return Response.json(
              { ok: false, error: "Image prompt is required" },
              { status: 400 },
            );
          }

          // 1. Try Gemini image generation / editing when GEMINI_API_KEY is configured
          const ai = getGeminiClient();
          if (ai) {
            try {
              const parts: Array<
                | { type: "text"; text: string }
                | { type: "image"; data: string; mime_type: string }
              > = [{ type: "text", text: prompt }];
              if (imageDataUrl) {
                const m = imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
                if (m) {
                  parts.push({
                    type: "image",
                    mime_type: m[1],
                    data: m[2],
                  });
                }
              }
              const interaction = await ai.interactions.create({
                model: "gemini-2.5-flash-image",
                input:
                  parts.length === 1
                    ? prompt
                    : [{ type: "user_input", content: parts }],
                response_modalities: ["image"],
              } as Parameters<typeof ai.interactions.create>[0]);
              const outputs = (
                interaction as {
                  outputs?: {
                    type?: string;
                    data?: string;
                    mime_type?: string;
                  }[];
                }
              ).outputs;
              const img = outputs?.find((o) => o.type === "image" && o.data);
              if (img?.data) {
                const mime = img.mime_type || "image/png";
                return Response.json({
                  ok: true,
                  url: `data:${mime};base64,${img.data}`,
                  prompt,
                  mode: imageDataUrl ? "edit" : "generate",
                });
              }
            } catch {
              // Fall through to keyless engine below
            }
          }

          // 2. Keyless real image generation fallback (fetched server-side for crisp CORS-free display)
          const seed = Math.floor(Math.random() * 999999);
          const remoteUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=768&seed=${seed}&nologo=true`;
          const res = await fetch(remoteUrl, {
            signal: AbortSignal.timeout(25000),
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
          const ct = res.headers.get("content-type") || "image/jpeg";
          const buf = Buffer.from(await res.arrayBuffer());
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
