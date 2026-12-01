import { definePlugin } from "emdash";
import { publishedUrl, readKey, submitPublished } from "./indexnow.mjs";

export function createPlugin() {
  return definePlugin({
    id: "ahirim-indexnow",
    version: "1.0.0",
    capabilities: ["content:read", "network:request"],
    allowedHosts: ["ahirimcebimde.com", "api.indexnow.org"],
    hooks: {
      "content:afterPublish": async ({ collection, content }, ctx) => {
        const key = readKey();
        const url = publishedUrl(collection, content);
        if (!key || !url || !ctx.http) return;
        try {
          const result = await submitPublished(url, key, (input, init) => ctx.http.fetch(input, init));
          if (result.kind === "accepted" || result.kind === "key-pending") ctx.log.info("IndexNow notification", result);
          else ctx.log.warn("IndexNow notification not accepted", result);
        } catch {
          // Keep notification errors independent of successful site publication.
          ctx.log.warn("IndexNow could not verify or send the URL");
        }
      },
    },
  });
}
