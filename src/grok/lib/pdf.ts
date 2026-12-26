// @ts-nocheck
import { jsPDF } from "jspdf";

/* ---------- palette (matches the app) ---------- */
const INK = [17, 17, 17];
const MUTED = [124, 124, 130];
const LINE = [229, 229, 234];
const BLUE = [0, 122, 255];
const VIOLET = [94, 92, 230];
const PINK = [191, 90, 242];
const TINT = [242, 245, 252];
const ZEBRA = [247, 248, 251];

const clean = (s: string) =>
  s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").replace(/\*(.+?)\*/g, "$1").replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/•/g, "-").replace(/…/g, "...")
    .replace(/→/g, "->").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/€/g, "EUR ").replace(/✓|✅/g, "[x]")
    .replace(/[^\x00-\xFF]/g, "");

export function makePdf(title: string, markdown: string): { blob: Blob; url: string; filename: string } {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  const maxW = W - M * 2;
  const HEAD = 138;
  let y = HEAD + 34;
  let page = 1;

  const accentFor = (level: number) => (level <= 1 ? BLUE : level === 2 ? VIOLET : [70, 70, 78]);

  const newPage = () => { doc.addPage(); page += 1; y = M + 6; };
  const ensure = (h: number) => { if (y + h > H - 52) newPage(); };

  /* ---------- cover band ---------- */
  const drawBand = () => {
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const c = [
        Math.round(BLUE[0] + (PINK[0] - BLUE[0]) * t * 0.85),
        Math.round(BLUE[1] + (VIOLET[1] - BLUE[1]) * t),
        Math.round(BLUE[2] + (PINK[2] - BLUE[2]) * t * 0.9),
      ];
      doc.setFillColor(c[0], c[1], c[2]);
      doc.rect(0, (HEAD / steps) * i, W, HEAD / steps + 1, "F");
    }
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(M, 26, 34, 34, 10, 10, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(19); doc.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
    doc.text("V", M + 11, 50);
    doc.setFontSize(8.5); doc.setTextColor(255, 255, 255);
    doc.text("VISAHOBE PTE. LTD.   ·   AI AGENT", M + 44, 47);
    doc.setFont("helvetica", "bold"); doc.setFontSize(21);
    const tl = doc.splitTextToSize(clean(title) || "Document", maxW - 4).slice(0, 2);
    tl.forEach((l: string, i: number) => doc.text(l, M, 84 + i * 25));
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(235, 240, 255);
    doc.text(`${new Date().toLocaleString()}  ·  VisaHOBe AI Agent`, M, HEAD - 18);
  };
  drawBand();

  /* ---------- body ---------- */
  const lines = markdown.replace(/\r/g, "").split("\n");
  let inCode = false;
  let skippedTitle = false;

  for (const raw of lines) {
    if (raw.trim().startsWith("```")) { inCode = !inCode; y += inCode ? 4 : 8; continue; }

    if (inCode) {
      doc.setFont("courier", "normal"); doc.setFontSize(8.8); doc.setTextColor(58, 58, 64);
      const wrapped = doc.splitTextToSize(clean(raw) || " ", maxW - 22);
      const h = wrapped.length * 12 + 10;
      ensure(h);
      doc.setFillColor(245, 245, 247); doc.roundedRect(M, y - 2, maxW, h, 6, 6, "F");
      doc.setDrawColor(226, 226, 232); doc.setLineWidth(0.6); doc.roundedRect(M, y - 2, maxW, h, 6, 6, "S");
      wrapped.forEach((l: string, i: number) => doc.text(l, M + 11, y + 11 + i * 12));
      y += h + 4; continue;
    }

    const line = raw.trimEnd();
    if (!line.trim()) { y += 7; continue; }

    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      if (level === 1 && !skippedTitle && clean(h[2]).toLowerCase() === clean(title).toLowerCase()) { skippedTitle = true; continue; }
      const size = level <= 1 ? 17 : level === 2 ? 13.5 : 11.5;
      ensure(size + 26);
      y += level <= 2 ? 12 : 8;
      const a = accentFor(level);
      doc.setFillColor(a[0], a[1], a[2]);
      doc.roundedRect(M, y - 1, 3.4, size + 3, 2, 2, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(size); doc.setTextColor(a[0], a[1], a[2]);
      for (const l of doc.splitTextToSize(clean(h[2]), maxW - 14)) { ensure(size + 8); doc.text(l, M + 12, y + size * 0.72); y += size + 5; }
      if (level <= 2) { doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.8); doc.line(M + 12, y + 3, W - M, y + 3); y += 9; }
      y += 3; continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { ensure(16); doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.8); doc.line(M, y + 2, W - M, y + 2); y += 16; continue; }

    /* ---------- table ---------- */
    if (/^\|/.test(line.trim())) {
      if (/^\|?\s*:?-{2,}/.test(line.trim().replace(/^\|/, ""))) continue;
      const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => clean(c.trim()));
      const cw = maxW / cells.length;
      doc.setFont("helvetica", "bold"); doc.setFontSize(9);
      const wrapped = cells.map((c) => doc.splitTextToSize(c, cw - 12));
      const rh = Math.max(...wrapped.map((w) => w.length)) * 11.5 + 12;
      ensure(rh + 2);
      doc.setFillColor(TINT[0], TINT[1], TINT[2]); doc.roundedRect(M, y - 9, maxW, rh, 5, 5, "F");
      doc.setTextColor(38, 38, 44);
      wrapped.forEach((w, i) => doc.text(w, M + i * cw + 7, y + 3));
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.5); doc.line(M, y + rh - 9, W - M, y + rh - 9);
      y += rh + 4; continue;
    }

    /* ---------- quote ---------- */
    if (/^>\s?/.test(line)) {
      doc.setFont("helvetica", "italic"); doc.setFontSize(10.5); doc.setTextColor(64, 64, 72);
      const wrapped = doc.splitTextToSize(clean(line.replace(/^>\s?/, "")), maxW - 26);
      const hq = wrapped.length * 13 + 14;
      ensure(hq);
      doc.setFillColor(TINT[0], TINT[1], TINT[2]); doc.roundedRect(M, y - 10, maxW, hq, 6, 6, "F");
      doc.setFillColor(BLUE[0], BLUE[1], BLUE[2]); doc.roundedRect(M, y - 10, 3, hq, 1.5, 1.5, "F");
      wrapped.forEach((l: string, i: number) => doc.text(l, M + 14, y + 2 + i * 13));
      y += hq + 6; continue;
    }

    /* ---------- list ---------- */
    const bullet = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      const indent = M + 4 + Math.min(bullet[1].length, 8) * 5;
      const numbered = /\d/.test(bullet[2]);
      const body = clean(bullet[3]);
      doc.setFontSize(10.5);
      doc.setFont("helvetica", "normal");
      const bold = /^\*\*/.test(bullet[3].trim());
      const wl = doc.splitTextToSize(body, maxW - (indent - M) - 20);
      ensure(wl.length * 14 + 4);
      if (numbered) {
        doc.setFillColor(BLUE[0], BLUE[1], BLUE[2]);
        doc.circle(indent + 5, y - 3, 6.2, "F");
        doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(7.6);
        doc.text(bullet[2].replace(/[.)]/, ""), indent + 5, y - 0.6, { align: "center" });
      } else {
        doc.setFillColor(bold ? BLUE[0] : 180, bold ? BLUE[1] : 182, bold ? BLUE[2] : 190);
        doc.circle(indent + 4, y - 3.4, bold ? 2.6 : 2, "F");
      }
      doc.setTextColor(40, 40, 46); doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(10.5);
      wl.forEach((l: string, i: number) => { ensure(14); doc.text(l, indent + 15, y + i * 14); });
      y += wl.length * 14 + 4; continue;
    }

    /* ---------- paragraph ---------- */
    const isBold = /^\*\*.+\*\*:?$/.test(line.trim());
    doc.setFont("helvetica", isBold ? "bold" : "normal"); doc.setFontSize(10.5); doc.setTextColor(40, 40, 46);
    const wrapped = doc.splitTextToSize(clean(line), maxW);
    ensure(wrapped.length * 14 + 4);
    wrapped.forEach((l: string) => { ensure(14); doc.text(l, M, y + 8); y += 14; });
    y += 4;
  }

  /* ---------- footer on every page ---------- */
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFillColor(LINE[0], LINE[1], LINE[2]); doc.rect(M, H - 42, maxW, 0.8, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6); doc.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
    doc.text("VISAHOBE", M, H - 26);
    doc.setFont("helvetica", "normal"); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text(clean(title).slice(0, 58), M + 52, H - 26);
    doc.setFillColor(TINT[0], TINT[1], TINT[2]); doc.roundedRect(W - M - 54, H - 34, 54, 16, 8, 8, "F");
    doc.setTextColor(70, 70, 78); doc.setFont("helvetica", "bold"); doc.setFontSize(8);
    doc.text(`${i} / ${pages}`, W - M - 27, H - 23, { align: "center" });
  }

  const filename = (clean(title).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "visahobe-document") + ".pdf";
  const blob = doc.output("blob");
  return { blob, url: URL.createObjectURL(blob), filename };
}

export function downloadUrl(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
}

export function pdfFromMarkdown(title: string, md: string) {
  const r = makePdf(title, md);
  downloadUrl(r.url, r.filename);
  return r;
}

const escHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const inlineMdToHtml = (s: string) =>
  escHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" style="color:#007aff;text-decoration:none">$1</a>');

export function markdownToDocHtml(title: string, md: string): string {
  const lines = md.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  let inList = false;
  let inTable = false;
  let tableHeaderDone = false;

  const closeList = () => { if (inList) { out.push("</ul>"); inList = false; } };
  const closeTable = () => { if (inTable) { out.push("</tbody></table>"); inTable = false; tableHeaderDone = false; } };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { closeList(); closeTable(); continue; }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { closeList(); closeTable(); out.push('<hr style="border:none;border-top:1px solid #d7dce5;margin:14px 0"/>'); continue; }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeList(); closeTable();
      const lvl = h[1].length;
      const sz = lvl === 1 ? "19pt" : lvl === 2 ? "14pt" : "11.5pt";
      out.push(`<h${lvl} style="color:#0a58ca;font-size:${sz};margin:16px 0 6px;border-bottom:${lvl <= 2 ? "1px solid #e6ebf5" : "none"};padding-bottom:3px">${inlineMdToHtml(h[2])}</h${lvl}>`);
      continue;
    }
    if (/^\|/.test(line.trim())) {
      closeList();
      if (/^\|?\s*:?-{2,}/.test(line.trim().replace(/^\|/, ""))) continue;
      const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => inlineMdToHtml(c.trim()));
      if (!inTable) {
        out.push('<table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:10.5pt"><thead><tr>');
        out.push(cells.map((c) => `<th style="background:#eef4ff;border:1px solid #cfd8e8;padding:7px 9px;text-align:left;font-weight:700">${c}</th>`).join(""));
        out.push("</tr></thead><tbody>");
        inTable = true;
        tableHeaderDone = true;
      } else if (tableHeaderDone) {
        out.push("<tr>" + cells.map((c) => `<td style="border:1px solid #dde3ee;padding:7px 9px;vertical-align:top">${c}</td>`).join("") + "</tr>");
      }
      continue;
    }
    closeTable();
    if (/^>\s?/.test(line)) {
      closeList();
      out.push(`<blockquote style="border-left:4px solid #007aff;background:#f3f7ff;padding:8px 12px;margin:10px 0">${inlineMdToHtml(line.replace(/^>\s?/, ""))}</blockquote>`);
      continue;
    }
    const li = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (li) {
      if (!inList) { out.push('<ul style="margin:6px 0 6px 18px">'); inList = true; }
      const item = li[1].replace(/^\[ \]\s*/, "☐ ").replace(/^\[x\]\s*/i, "☑ ");
      out.push(`<li style="margin:4px 0">${inlineMdToHtml(item)}</li>`);
      continue;
    }
    closeList();
    out.push(`<p style="margin:6px 0">${inlineMdToHtml(line)}</p>`);
  }
  closeList(); closeTable();

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="bn">
<head>
<meta charset="utf-8" />
<title>${escHtml(title)}</title>
<style>
  body { font-family: "Hind Siliguri", "Nirmala UI", "Segoe UI", Arial, sans-serif; color: #16181d; line-height: 1.65; margin: 28px 34px; }
  .banner { background: #0a84ff; color: #fff; padding: 18px 22px; border-radius: 10px; margin-bottom: 18px; }
  .banner small { letter-spacing: 1.5px; opacity: .9; font-size: 8.5pt; }
  .banner h1 { margin: 4px 0 2px; font-size: 18pt; color: #fff; border: none; }
  .footer { margin-top: 26px; padding-top: 10px; border-top: 1px solid #d7dce5; color: #667085; font-size: 9pt; }
</style>
</head>
<body>
  <div class="banner">
    <small>VISAHOBE PTE. LTD. · VISAHOBE AI AGENT</small>
    <h1>${escHtml(title)}</h1>
    <div style="font-size:9pt;opacity:.92">${new Date().toLocaleString()}</div>
  </div>
  ${out.join("\n")}
  <div class="footer">Generated exclusively by VisaHOBe AI Agent · VisaHOBe PTE. LTD.</div>
</body>
</html>`;
}

export function makeDoc(title: string, markdown: string): { blob: Blob; url: string; filename: string } {
  const html = markdownToDocHtml(title, markdown);
  const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
  const safe = (clean(title).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "visahobe-document");
  return { blob, url: URL.createObjectURL(blob), filename: `${safe}.doc` };
}

export function docFromMarkdown(title: string, md: string) {
  const r = makeDoc(title, md);
  downloadUrl(r.url, r.filename);
  return r;
}
