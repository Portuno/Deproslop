import { parseFeed as parseFeedRaw, parseRedditListing as parseRedditRaw, parseYoutubeApi as parseYoutubeRaw } from '../shared/parse-feed.mjs'
import type { Post, SourceId } from './types'

export function asPosts(rows: unknown[], origin: 'feed' | 'manual' = 'feed'): Post[] {
  const now = Date.now()
  return rows.map((row, index) => {
    const item = row as Partial<Post>
    return {
      id: String(item.id || `row:${index}`),
      source: (item.source || 'manual') as SourceId,
      author: item.author || '—',
      title: item.title || 'Sin título',
      text: item.text || '',
      url: item.url || '',
      thumbnail: item.thumbnail,
      createdAt: item.createdAt,
      feedLabel: item.feedLabel || item.source || 'manual',
      origin,
      addedAt: now - index,
    }
  })
}

export function parseFeed(xml: string, meta: { source: SourceId; feedLabel: string }): Post[] {
  return asPosts(parseFeedRaw(xml, meta))
}

export function parseRedditListing(raw: string, subreddit: string): Post[] {
  return asPosts(parseRedditRaw(raw, subreddit))
}

export function parseYoutubeApi(raw: string, label: string): Post[] {
  return asPosts(parseYoutubeRaw(raw, label))
}
