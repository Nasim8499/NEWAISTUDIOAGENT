import { createFileRoute } from "@tanstack/react-router";
import { inflateRawSync, inflateSync } from "node:zlib";

function decodePdfLiteral(s: string): string {
  return s
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\")
    .replace(/\\([0-7]{1,3})/g, (_, oct: string) =>
      String.fromCharCode(parseInt(oct, 8)),
    );
}

function extractPdfOperators(chunk: string): string {
  const out: string[] = [];
  // Match (text) Tj
  const tj = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = tj.exec(chunk)) !== null) {
    const t = decodePdfLiteral(m[1] ?? "").trim();
    if (t) out.push(t);
  }
  // Match [(a) -10 (b)] TJ
  const tjArr = /\[([\s\S]*?)\]\s*TJ/g;
  while ((m = tjArr.exec(chunk)) !== null) {
    const inner = m[1] ?? "";
    const parts: string[] = [];
    const lit = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let p: RegExpExecArray | null;
    while ((p = lit.exec(inner)) !== null) {
      parts.push(decodePdfLiteral(p[1] ?? ""));
    }
    const joined = parts.join("").trim();
    if (joined) out.push(joined);
  }
  return out.join(" ");
}

function extractPdf(buf: Buffer): { text: string; metadata: Record<string, string> } {
  const latin = buf.toString("latin1");
  const metadata: Record<string, string> = {};
  const metaKeys = ["Title", "Author", "Subject", "Creator", "Producer", "CreationDate", "ModDate"];
  for (const key of metaKeys) {
    const m = latin.match(new RegExp(`\\/${key}\\s*\\(([^()\\\\]*(?:\\\\.[^()\\\\]*)*)\\)`));
    if (m?.[1]) {
      metadata[key] = decodePdfLiteral(m[1]).replace(/[^\x20-\x7E\u00A0-\u024F]/g, "").trim();
    }
  }
  const pageMatches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
  if (pageMatches) metadata["PagesApprox"] = String(pageMatches.length);

  const chunks: string[] = [];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm: RegExpExecArray | null;
  let count = 0;
  while ((sm = streamRegex.exec(latin)) !== null && count < 80) {
    count++;
    const rawStr = sm[1] ?? "";
    const rawBuf = Buffer.from(rawStr, "latin1");
    let decoded = "";
    try {
      decoded = inflateSync(rawBuf).toString("latin1");
    } catch {
      try {
        decoded = inflateRawSync(rawBuf).toString("latin1");
      } catch {
        decoded = rawStr;
      }
    }
    const ops = extractPdfOperators(decoded);
    if (ops.length > 2) {
      chunks.push(ops);
    }
  }

  let text = chunks.join("\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 40) {
    // Fallback: collect readable ASCII runs from uncompressed text
    const fallback = latin
      .replace(/[^\x20-\x7E\n]/g, " ")
      .replace(/\s{2,}/g, " ")
      .match(/[A-Za-z0-9.,:/@\-+()]{4,}(?:\s+[A-Za-z0-9.,:/@\-+()]{2,}){2,}/g);
    if (fallback?.length) {
      text = fallback
        .filter((s) => !/^(endobj|endstream|stream|obj|xref|trailer|FlateDecode|FontDescriptor)/i.test(s))
        .slice(0, 60)
        .join("\n");
    }
  }

  return { text: text.slice(0, 24000), metadata };
}

function extractZipXmlText(buf: Buffer): string {
  // Minimal ZIP local-file scanner for DOCX/XLSX/PPTX XML text extraction
  const xmlTexts: string[] = [];
  let offset = 0;
  while (offset + 30 < buf.length && xmlTexts.length < 24) {
    const sig = buf.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length || compSize === 0) break;

    if (
      /(^word\/document\.xml$|^word\/header|^word\/footer|^xl\/sharedStrings\.xml$|^ppt\/slides\/slide\d+\.xml$)/i.test(
        name,
      )
    ) {
      const slice = buf.subarray(dataStart, dataEnd);
      try {
        const rawXml =
          method === 8 ? inflateRawSync(slice).toString("utf8") : slice.toString("utf8");
        const plain = rawXml
          .replace(/<\/(?:w:p|a:p|si|row)>/gi, "\n")
          .replace(/<[^>]+>/g, " ")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/[ \t]+/g, " ")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
        if (plain) xmlTexts.push(plain);
      } catch {
        // skip unreadable entry
      }
    }
    offset = dataEnd;
  }
  return xmlTexts.join("\n\n").slice(0, 24000);
}

export const Route = createFileRoute("/api/extract-doc")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const contentType = request.headers.get("content-type") || "";
          if (!contentType.includes("multipart/form-data")) {
            return Response.json(
              { error: "Expected multipart/form-data file upload" },
              { status: 400 },
            );
          }

          const form = await request.formData();
          const file = form.get("file");
          if (!(file instanceof File)) {
            return Response.json({ error: "No file provided" }, { status: 400 });
          }

          const name = file.name || "attachment";
          const mime = file.type || "application/octet-stream";
          const size = file.size;
          const arrayBuf = await file.arrayBuffer();
          const buf = Buffer.from(arrayBuf);
          const lower = name.toLowerCase();

          // PDF extraction + forensic metadata
          if (mime === "application/pdf" || lower.endsWith(".pdf") || buf.subarray(0, 5).toString("latin1") === "%PDF-") {
            const { text, metadata } = extractPdf(buf);
            const metaSummary = Object.entries(metadata)
              .map(([k, v]) => `- ${k}: ${v}`)
              .join("\n");
            const combined = [
              `File: ${name} (PDF, ${Math.max(1, Math.ceil(size / 1024))} KB)`,
              metaSummary ? `PDF Forensic Metadata:\n${metaSummary}` : "PDF Metadata: none detected (could be flattened/re-printed or screenshot-to-PDF).",
              text
                ? `Extracted Text:\n${text}`
                : "Note: No selectable text stream was found inside this PDF (likely a scanned image or screenshot PDF). Ask for key numbers/fields or configure GEMINI_API_KEY in Settings > Secrets for direct visual OCR.",
            ].join("\n\n");
            return Response.json({
              name,
              size,
              type: mime,
              kind: "pdf",
              metadata,
              text: combined,
            });
          }

          // Office XML documents (DOCX / XLSX / PPTX)
          if (/\.(docx|xlsx|pptx)$/i.test(lower) || /officedocument/i.test(mime)) {
            const text = extractZipXmlText(buf);
            return Response.json({
              name,
              size,
              type: mime,
              kind: "doc",
              text: text
                ? `File: ${name} (${Math.max(1, Math.ceil(size / 1024))} KB)\n\n${text}`
                : `File: ${name} (${Math.max(1, Math.ceil(size / 1024))} KB) — binary Office document attached; no plain XML text extracted.`,
            });
          }

          // Text / code / structured documents
          if (
            /^text\/|json|csv|xml|markdown|javascript|typescript|yaml/i.test(mime) ||
            /\.(txt|md|csv|json|ts|tsx|js|jsx|html|htm|css|py|xml|yml|yaml|sql|log|rtf|env|ini|sh|bat|doc)$/i.test(lower)
          ) {
            const rawText = buf.toString("utf8").slice(0, 24000);
            return Response.json({
              name,
              size,
              type: mime,
              kind: "text",
              text: rawText,
            });
          }

          // Generic fallback for any other file type
          const asciiHint = buf
            .subarray(0, Math.min(buf.length, 64000))
            .toString("latin1")
            .replace(/[^\x20-\x7E\n]/g, " ")
            .replace(/\s{2,}/g, " ")
            .trim()
            .slice(0, 4000);

          return Response.json({
            name,
            size,
            type: mime,
            kind: "file",
            text: `File: ${name} (${mime}, ${Math.max(1, Math.ceil(size / 1024))} KB)\nReadable header/content excerpt:\n${asciiHint || "(binary file with no plain text)"}`,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Failed to inspect file";
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
