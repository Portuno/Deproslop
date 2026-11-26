declare module './shared/fetch-feed.mjs' {
  export function fetchAllowedFeed(rawUrl: string): Promise<{ status: number; body: string; type: string }>
}

declare module '../shared/parse-feed.mjs' {
  export function parseFeed(xml: string, meta: { source: string; feedLabel: string }): unknown[]
  export function parseRedditListing(raw: string, subreddit: string): unknown[]
  export function parseYoutubeApi(raw: string, label: string): unknown[]
}

declare module '../../shared/parse-feed.mjs' {
  export function parseFeed(xml: string, meta: { source: string; feedLabel: string }): unknown[]
  export function parseRedditListing(raw: string, subreddit: string): unknown[]
  export function parseYoutubeApi(raw: string, label: string): unknown[]
}
