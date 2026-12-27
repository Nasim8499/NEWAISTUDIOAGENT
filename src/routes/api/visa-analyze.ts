import { createFileRoute } from "@tanstack/react-router";
import { getGeminiClient } from "@/lib/gemini.server";
import { buildAgentBrainContext } from "@/lib/visa-brain.server";

interface UploadedDocInput {
  name: string;
  size: number;
  type?: string;
  content: string;
}

interface AnalyzeRequestBody {
  destination?: string;
  visaType?: string;
  language?: "bn" | "en" | "auto";
  description?: string;
  documents?: UploadedDocInput[];
}

export interface VisaAnalysisResult {
  case_id: string;
  destination: string;
  visa_type: string;
  verdict: "GREEN" | "AMBER" | "RED";
  fixable_in: "1w" | "1m" | "3m" | "6m" | "not_fixable";
  escalate_to_human: boolean;
  summary: string;
  key_details: string[];
  refusal_codes: string[];
  blockers: string[];
  document_checks: {
    doc_name: string;
    status: "OK" | "WARN" | "FAIL";
    issues: string[];
    remedy: string;
  }[];
  next_steps: string[];
  route_recommendation: string;
  model_used: string;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/```json\s*/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function callOpenAiJson(
  url: string,
  headers: Record<string, string>,
  model: string,
  system: string,
  user: string,
): Promise<string> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.2,
      stream: false,
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => res.statusText);
    let msg = t || `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(t) as {
        error?: { message?: string } | string;
        message?: string;
      };
      msg =
        (typeof parsed.error === "object" ? parsed.error?.message : parsed.error) ||
        parsed.message ||
        msg;
    } catch {
      // keep raw text
    }
    throw new Error(msg);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content ?? "";
}

function normalizeResult(
  parsed: Record<string, unknown> | null,
  fallbackText: string,
  body: AnalyzeRequestBody,
  modelUsed: string,
): VisaAnalysisResult {
  const caseId = `VS-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const rawVerdict = String(parsed?.["verdict"] ?? "AMBER").toUpperCase();
  const verdict: "GREEN" | "AMBER" | "RED" =
    rawVerdict === "GREEN" || rawVerdict === "RED" ? rawVerdict : "AMBER";
  const rawFix = String(parsed?.["fixable_in"] ?? "1m");
  const validFix = ["1w", "1m", "3m", "6m", "not_fixable"];
  const fixable_in = (
    validFix.includes(rawFix) ? rawFix : "1m"
  ) as VisaAnalysisResult["fixable_in"];

  const toStringArray = (v: unknown): string[] =>
    Array.isArray(v) ? v.map((x) => String(x)).filter(Boolean) : [];

  const rawDocs = Array.isArray(parsed?.["document_checks"])
    ? parsed?.["document_checks"]
    : [];
  const docChecks = rawDocs.map((d) => {
    const obj = (d ?? {}) as Record<string, unknown>;
    const st = String(obj["status"] ?? "WARN").toUpperCase();
    return {
      doc_name: String(obj["doc_name"] ?? "Document"),
      status: (st === "OK" || st === "FAIL" ? st : "WARN") as "OK" | "WARN" | "FAIL",
      issues: toStringArray(obj["issues"]),
      remedy: String(obj["remedy"] ?? "Provide verified original PDF documentation."),
    };
  });

  if (!docChecks.length && Array.isArray(body.documents) && body.documents.length) {
    for (const d of body.documents) {
      const isImg = /image|screenshot|png|jpg|jpeg/i.test(d.type || d.name);
      docChecks.push({
        doc_name: d.name,
        status: isImg ? "WARN" : "OK",
        issues: isImg ? ["Uploaded as image/screenshot — verify PDF metadata & seal clarity."] : [],
        remedy: isImg ? "Request official bank/authority exported PDF where possible." : "Ensure exact name & date spelling match passport.",
      });
    }
  }

  return {
    case_id: String(parsed?.["case_id"] || caseId),
    destination: String(parsed?.["destination"] || body.destination || "Not specified"),
    visa_type: String(parsed?.["visa_type"] || body.visaType || "Visitor"),
    verdict,
    fixable_in,
    escalate_to_human: Boolean(parsed?.["escalate_to_human"] ?? verdict === "RED"),
    summary: String(
      parsed?.["summary"] ||
        fallbackText.replace(/```json[\s\S]*?```/g, "").trim().slice(0, 600) ||
        "Case evaluated using the visa-case-engine brain.",
    ),
    key_details: toStringArray(parsed?.["key_details"]),
    refusal_codes: toStringArray(parsed?.["refusal_codes"]),
    blockers: toStringArray(parsed?.["blockers"]),
    document_checks: docChecks,
    next_steps: toStringArray(parsed?.["next_steps"]),
    route_recommendation: String(
      parsed?.["route_recommendation"] ||
        "Strengthen documented evidence before filing; avoid appealing without correcting root blockers.",
    ),
    model_used: modelUsed,
  };
}

export const Route = createFileRoute("/api/visa-analyze")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as AnalyzeRequestBody;
          const description = String(body.description ?? "").trim();
          const docs = Array.isArray(body.documents) ? body.documents.slice(0, 12) : [];

          if (!description && !docs.length) {
            return Response.json(
              { error: "Please describe the visa case or attach at least one document." },
              { status: 400 },
            );
          }

          const docsSummary = docs
            .map(
              (d, i) =>
                `### Document ${i + 1}: ${d.name} (${d.type || "unknown"}, ${Math.round((d.size || 0) / 1024)} KB)\n${String(d.content || "[Binary/image file uploaded — inspect filename & format]").slice(0, 4000)}`,
            )
            .join("\n\n");

          const brain = buildAgentBrainContext(
            "visa",
            `${body.destination ?? ""} ${body.visaType ?? ""} ${description} ${docs.map((d) => d.name).join(" ")}`,
          );

          const langPref =
            body.language === "bn"
              ? "Write summary, blockers, document issues, remedies, next_steps, and route_recommendation in natural fluent Bangla (বাংলা), keeping visa codes and JSON keys in English."
              : "Write in clear, direct English (or match the applicant's language if Bangla).";

          const systemPrompt = `You are the nSpace Visa Case Engine AI Gateway analyzer.
Apply strict non-hedging verdict discipline (temperature 0.2): never say "maybe", "depends", or "it is suggested".
Analyze the applicant's case description and uploaded documents, identify key details, refusal codes, financial/forensic risks, missing evidence, and concrete personalized next steps.
${langPref}

${brain.extraSystem}

Respond with ONLY a valid JSON object matching this exact schema:
{
  "case_id": "VS-XXXX",
  "destination": "string",
  "visa_type": "string",
  "verdict": "GREEN" | "AMBER" | "RED",
  "fixable_in": "1w" | "1m" | "3m" | "6m" | "not_fixable",
  "escalate_to_human": true | false,
  "summary": "Direct verdict first, then core reason and path.",
  "key_details": ["key fact extracted from case/docs"],
  "refusal_codes": ["exact code if present e.g. V4.2(a), 214(b), 179(b)"],
  "blockers": ["concrete blocker preventing approval"],
  "document_checks": [
    {
      "doc_name": "string",
      "status": "OK" | "WARN" | "FAIL",
      "issues": ["specific issue found"],
      "remedy": "exact fix"
    }
  ],
  "next_steps": ["ordered concrete action 1", "action 2", "action 3"],
  "route_recommendation": "New application vs Appeal vs 3-6 month rebuild — explain clearly."
}`;

          const userPrompt = `Destination: ${body.destination || "Not specified"}
Visa Type: ${body.visaType || "Not specified"}

Case Description:
${description || "(No text description provided — rely on attached documents.)"}

Uploaded Documents (${docs.length}):
${docsSummary || "(No documents attached.)"}`;

          // Try configured AI Gateway providers in priority order (zero hardcoded secrets)
          const opencodeBase = (
            process.env["OPENCODE_BASE_URL"] ||
            "https://opencode.ai/inference/openai/v1"
          ).replace(/\/$/, "");
          const opencodeKeys = [
            process.env["OPENCODE_API_KEY"],
            process.env["OPENCODE_API_KEY_FALLBACK"],
          ].filter((k): k is string => Boolean(k && k.trim()));
          const deepseekKey = process.env["DEEPSEEK_API_KEY"];
          const openrouterKey = process.env["OPENROUTER_API_KEY"];
          const gemini = getGeminiClient();

          let rawText = "";
          let modelUsed = "";

          for (const key of opencodeKeys) {
            if (rawText) break;
            try {
              rawText = await callOpenAiJson(
                `${opencodeBase}/chat/completions`,
                { Authorization: `Bearer ${key}` },
                "deepseek-v4.1-flash-free",
                systemPrompt,
                userPrompt,
              );
              modelUsed = "opencode/deepseek-v4.1-flash-free";
            } catch {
              // continue to next key/gateway
            }
          }

          if (!rawText && deepseekKey) {
            try {
              rawText = await callOpenAiJson(
                "https://api.deepseek.com/chat/completions",
                { Authorization: `Bearer ${deepseekKey}` },
                "deepseek-chat",
                systemPrompt,
                userPrompt,
              );
              modelUsed = "deepseek/deepseek-chat";
            } catch {
              // continue
            }
          }

          if (!rawText && openrouterKey) {
            try {
              rawText = await callOpenAiJson(
                "https://openrouter.ai/api/v1/chat/completions",
                {
                  Authorization: `Bearer ${openrouterKey}`,
                  "HTTP-Referer": "https://nspace.local",
                  "X-Title": "nSpace AI Gateway",
                },
                "openrouter/free",
                systemPrompt,
                userPrompt,
              );
              modelUsed = "openrouter/free";
            } catch {
              // continue
            }
          }

          if (!rawText && gemini) {
            try {
              const res = await gemini.interactions.create({
                model: "gemini-helium",
                input: userPrompt,
                system_instruction: systemPrompt,
                store: false,
              });
              rawText = res.output_text ?? "";
              if (rawText) {
                modelUsed = "gemini/gemini-helium";
              }
            } catch {
              // continue to keyless free fallback
            }
          }

          if (!rawText) {
            rawText = await callOpenAiJson(
              "https://text.pollinations.ai/openai",
              {},
              "openai-fast",
              systemPrompt,
              userPrompt,
            );
            modelUsed = "free-gateway/openai-fast";
          }

          const parsed = extractJsonObject(rawText);
          const result = normalizeResult(parsed, rawText, body, modelUsed);
          return Response.json({ ok: true, result });
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Case analysis failed";
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
