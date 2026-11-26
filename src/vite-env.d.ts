/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module '../shared/parse-feed.mjs' {
  export function parseFeed(xml: string, meta: { source: string; feedLabel: string }): unknown[]
  export function parseRedditListing(raw: string, subreddit: string): unknown[]
  export function parseYoutubeApi(raw: string, label: string): unknown[]
}
