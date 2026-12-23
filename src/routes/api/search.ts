import { createFileRoute } from "@tanstack/react-router";

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function unwrapDdgUrl(href: string): string {
  try {
    if (href.includes("uddg=")) {
      const u = new URL(href.startsWith("//") ? "https:" + href : href);
      const target = u.searchParams.get("uddg");
      if (target) return target;
    }
    if (href.startsWith("//")) return "https:" + href;
    return href;
  } catch {
    return href;
  }
}

async function searchDuckDuckGo(query: string): Promise<SearchResult[]> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; nSpaceAgent/1.0; +https://example.com)",
      Accept: "text/html",
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const results: SearchResult[] = [];
  const blocks = html.split(/class="result__body"/).slice(1, 10);
  for (const block of blocks) {
    const linkMatch = block.match(
      /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/,
    );
    if (!linkMatch) continue;
    const rawUrl = unwrapDdgUrl(linkMatch[1] ?? "");
    const title = stripTags(linkMatch[2] ?? "");
    const snippetMatch = block.match(
      /class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/,
    );
    const snippet = stripTags(snippetMatch?.[1] ?? "");
    if (title && /^https?:\/\//i.test(rawUrl)) {
      results.push({ title, url: rawUrl, snippet });
    }
    if (results.length >= 8) break;
  }
  return results;
}

async function searchWikipedia(query: string): Promise<SearchResult[]> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=6`;
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: { search?: { title: string; snippet: string }[] };
  };
  return (data.query?.search ?? []).map((item) => ({
    title: item.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`,
    snippet: stripTags(item.snippet),
  }));
}

export const Route = createFileRoute("/api/search")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { query?: string };
          const query = String(body.query ?? "").trim();
          if (!query) {
            return Response.json(
              { error: "Missing search query" },
              { status: 400 },
            );
          }

          let results = await searchDuckDuckGo(query).catch(() => []);
          let source = "DuckDuckGo";
          if (!results.length) {
            results = await searchWikipedia(query).catch(() => []);
            source = "Wikipedia";
          }

          const text = results.length
            ? results
                .map(
                  (r, i) =>
                    `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}`,
                )
                .join("\n\n")
            : "No results found.";

          return Response.json({
            source,
            searchUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
            results,
            text,
          });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Search failed";
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
