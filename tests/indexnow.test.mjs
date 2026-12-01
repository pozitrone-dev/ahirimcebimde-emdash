import test from "node:test";
import assert from "node:assert/strict";
import { endpoint, origin, indexableHtml, publishedUrl, readKey, submitPublished, verificationResponse } from "../src/lib/indexnow.mjs";

const key = "a".repeat(48);
const url = origin + "/haberler/tarim/";
const head = `<html><head><link href='${url}' rel="canonical"></head><body>Yayında</body></html>`;

test("verifies only the exact key, production host and GET/HEAD", async () => {
  assert.equal(readKey({ INDEXNOW_KEY: key }), key);
  assert.equal(readKey({ INDEXNOW_KEY: "too-short" }), null);
  const path = origin + "/" + key + ".txt";
  assert.equal(await verificationResponse(new Request(path), key).text(), key);
  assert.equal(await verificationResponse(new Request(path, { method: "HEAD" }), key).text(), "");
  assert.equal(verificationResponse(new Request(path, { method: "POST" }), key), null);
  assert.equal(verificationResponse(new Request(path.replace("ahirimcebimde.com", "example.com")), key), null);
  assert.equal(verificationResponse(new Request(path), null), null);
});

test("allows only published canonical article paths", () => {
  const item = { slug: "tarim", status: "published" };
  assert.equal(publishedUrl("haberler", item), url);
  assert.equal(publishedUrl("posts", item), origin + "/blog/tarim/");
  for (const it of [{ slug: "../foo" }, { status: "draft" }, { seo: { noIndex: true } }, { seo: { canonical: "https://example.com/" } }]) {
    assert.equal(publishedUrl("haberler", { ...item, ...it }), null);
  }
  assert.equal(publishedUrl("pages", item), null);
});

test("rejects missing canonical, conflicting canonical, and article noindex", () => {
  assert.equal(indexableHtml(head, url), true);
  assert.equal(indexableHtml(head, url, "bingbot: noindex"), false);
  assert.equal(indexableHtml(head.replace("</head>", "<meta content='noindex, follow' name='robots'></head>"), url), false);
  assert.equal(indexableHtml(head.replace("</head>", "<link rel='canonical' href='https://example.com/'></head>"), url), false);
  assert.equal(indexableHtml("<head></head>", url), false);
});

test("sends only the public canonical URL and distinguishes 200 from 202", async () => {
  for (const status of [200, 202, 429]) {
    const requests = [];
    const result = await submitPublished(url, key, async (u, init) => {
      requests.push([u, init]);
      return u === url ? new Response(head, { headers: { "Content-Type": "text/html" } }) : new Response(null, { status });
    });
    assert.deepEqual(requests.map(([u]) => u), [url, endpoint]);
    assert.deepEqual(JSON.parse(requests[1][1].body), { host: "ahirimcebimde.com", key, urlList: [url] });
    assert.deepEqual(result, { kind: ({200:"accepted",202:"key-pending",429:"rejected"})[status], status });
  }
});

test("never sends an IndexNow request for a missing URL", async () => {
  let calls = 0;
  assert.deepEqual(await submitPublished(url, key, async () => {
    calls++;
    return new Response(null, { status: 404 });
  }), { kind: "page-not-ready", status: 404 });
  assert.equal(calls, 1);
});
