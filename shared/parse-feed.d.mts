export function parseFeed(xml: string, meta: { source: string; feedLabel: string }): unknown[]
export function parseRedditListing(raw: string, subreddit: string): unknown[]
export function parseYoutubeApi(raw: string, label: string): unknown[]
