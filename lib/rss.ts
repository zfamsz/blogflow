import Parser from "rss-parser";

export interface FeedItem {
  guid: string;
  title: string;
  link: string;
  publishedAt: string | null;
}

const parser = new Parser({
  timeout: 15000,
  headers: {
    "User-Agent": "BlogFlow/0.1 (+https://github.com/zfamsz/blogflow)",
  },
});

/** Fetch an RSS/Atom feed and return its items (feed order, newest first). */
export async function fetchFeedItems(rssUrl: string): Promise<FeedItem[]> {
  const feed = await parser.parseURL(rssUrl);
  return (feed.items || [])
    .map((item) => ({
      guid: (item.guid || item.link || item.title || "").trim(),
      title: (item.title || "(tanpa judul)").trim(),
      link: (item.link || "").trim(),
      publishedAt: item.isoDate || item.pubDate || null,
    }))
    .filter((item) => item.guid !== "" && item.link !== "");
}
