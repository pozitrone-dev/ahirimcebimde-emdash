export const origin = "https://ahirimcebimde.com";
export const endpoint = "https://api.indexnow.org/indexnow";

export function readKey(env = process.env) {
  const key = env.INDEXNOW_KEY;
  return typeof key === "string" && /^[a-f0-9]{32,64}$/.test(key) ? key : null;
}

export function verificationResponse(request, key) {
  if (!key || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  if (url.origin !== origin || url.pathname !== `/${key}.txt`) return null;
  return new Response(request.method === "HEAD" ? null : key, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function publishedUrl(collection, item) {
  const path = collection === "posts" ? "blog" : collection === "haberler" ? "haberler" : null;
  if (!path || item.status !== "published" || item.seo?.noIndex) return null;
  if (typeof item.slug !== "string" || !/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]{0,199}$/u.test(item.slug)) return null;
  const url = `${origin}/${path}/${encodeURIComponent(item.slug)}/`;
  if (item.seo?.canonical && item.seo.canonical !== url) return null;
  return url;
}

function attrs(tag) {
  const out = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)) {
    out[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4];
  }
  return out;
}

export function indexableHtml(html, url, robots = "") {
  if (/\bnoindex\b/i.test(robots)) return false;
  const head = html.match(/<head(?:\s[^>]*)?>([\s\S]*?)<\/head>/i)?.[1] ?? "";
  const links = Array.from(head.matchAll(/<link\b[^>]*>/gi), (m) => attrs(m[0]));
  const canonical = links.filter((link) => /^canonical$/i.test(link.rel ?? ""));
  if (canonical.length !== 1 || canonical[0].href !== url) return false;
  const metas = Array.from(head.matchAll(/<meta\b[^>]*>/gi), (m) => attrs(m[0]));
  return !metas.some((meta) =>
    /^(robots|bingbot|yandex|yandexbot|naver)$/i.test(meta.name ?? "") &&
    /\bnoindex\b/i.test(meta.content ?? "")
  );
}

export async function submitPublished(itemUrl, key, request = fetch) {
  const live = await request(itemUrl, {
    redirect: "error", headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(6500),
  });
  if (!live.ok || live.status !== 200 || !/text\/html/i.test(live.headers.get("Content-Type") ?? "")) {
    return { kind: "page-not-ready", status: live.status };
  }
  if (!indexableHtml(await live.text(), itemUrl, live.headers.get("X-Robots-Tag") ?? "")) {
    return { kind: "page-not-indexable" };
  }
  const result = await request(endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(6500),
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: "ahirimcebimde.com", key, urlList: [itemUrl] }),
  });
  return { kind: result.status === 200 ? "accepted" : result.status === 202 ? "key-pending" : "rejected", status: result.status };
}
