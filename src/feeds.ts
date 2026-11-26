import { parseFeed, parseRedditListing, parseYoutubeApi } from './parseFeed'
import type { Post, Settings, SourceId } from './types'

export interface FeedReport {
  posts: Post[]
  errors: string[]
}

export async function loadFeeds(settings: Settings): Promise<FeedReport> {
  const jobs: Promise<Post[]>[] = []
  const errors: string[] = []

  for (const sub of settings.subreddits) {
    jobs.push(
      fetchReddit(sub).catch((error) => {
        errors.push(`Reddit r/${sub}: ${messageOf(error)}`)
        return []
      }),
    )
  }

  for (const channel of settings.youtubeChannels) {
    jobs.push(
      fetchYoutube(channel.id, channel.label, settings.youtubeApiKey).catch((error) => {
        errors.push(`YouTube ${channel.label || channel.id}: ${messageOf(error)}`)
        return []
      }),
    )
  }

  if (settings.arxivCategories.length) {
    jobs.push(
      fetchArxiv(settings.arxivCategories).catch((error) => {
        errors.push(`PaperTok / arXiv: ${messageOf(error)}`)
        return []
      }),
    )
  }

  const groups = await Promise.all(jobs)
  return { posts: interleave(groups), errors }
}

async function fetchReddit(sub: string): Promise<Post[]> {
  const url = `https://www.reddit.com/r/${encodeURIComponent(sub)}/hot.json?limit=8`
  const body = await fetchPublic(url)
  if (body.trimStart().startsWith('{')) return parseRedditListing(body, sub)
  return parseFeed(body, { source: 'reddit', feedLabel: `r/${sub}` })
}

async function fetchYoutube(id: string, label: string, apiKey: string): Promise<Post[]> {
  if (apiKey.trim()) {
    try {
      return await fetchYoutubeApi(id, label, apiKey.trim())
    } catch (error) {
      const rss = await fetchYoutubeRss(id, label)
      if (rss.length) return rss
      throw error
    }
  }
  return fetchYoutubeRss(id, label)
}

async function fetchYoutubeApi(id: string, label: string, key: string): Promise<Post[]> {
  const url = new URL('https://www.googleapis.com/youtube/v3/search')
  url.searchParams.set('part', 'snippet')
  url.searchParams.set('channelId', id)
  url.searchParams.set('maxResults', '8')
  url.searchParams.set('order', 'date')
  url.searchParams.set('type', 'video')
  url.searchParams.set('key', key)
  const res = await fetch(url)
  const body = await res.text()
  if (!res.ok) throw new Error(`Data API ${res.status}`)
  return parseYoutubeApi(body, label)
}

async function fetchYoutubeRss(id: string, label: string): Promise<Post[]> {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(id)}`
  const xml = await fetchPublic(url)
  return parseFeed(xml, { source: 'youtube', feedLabel: label || 'YouTube' })
}

async function fetchArxiv(categories: string[]): Promise<Post[]> {
  const query = categories.map((cat) => `cat:${cat}`).join(' OR ')
  const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(query)}&max_results=12&sortBy=submittedDate&sortOrder=descending`
  const xml = await fetchPublic(url)
  return parseFeed(xml, { source: 'papertok', feedLabel: 'PaperTok · arXiv' })
}

export async function fetchPublic(url: string): Promise<string> {
  const res = await fetch(`/api/feed?url=${encodeURIComponent(url)}`)
  const text = await res.text()
  if (!res.ok) {
    let detail = text.slice(0, 180)
    try {
      detail = (JSON.parse(text) as { error?: string }).error || detail
    } catch {
      /* texto plano */
    }
    throw new Error(detail || `HTTP ${res.status}`)
  }
  if (/^\s*<!doctype html/i.test(text) || /^\s*<html/i.test(text)) {
    throw new Error('llegó HTML en vez del feed. Reddit a veces bloquea la IP del servidor; no es un muro de login.')
  }
  return text
}

export async function loadSeed(): Promise<Post[]> {
  const res = await fetch('/feed-seed.json')
  if (!res.ok) return []
  const data = (await res.json()) as { posts?: unknown[] }
  const now = Date.now()
  return (data.posts || []).map((row, index) => {
    const item = row as Post
    return { ...item, origin: 'feed' as const, addedAt: item.addedAt || now - index }
  })
}

export function interleave(groups: Post[][]): Post[] {
  const out: Post[] = []
  const seen = new Set<string>()
  const max = Math.max(0, ...groups.map((group) => group.length))
  for (let i = 0; i < max; i += 1) {
    for (const group of groups) {
      const post = group[i]
      if (!post || seen.has(post.id)) continue
      seen.add(post.id)
      out.push(post)
    }
  }
  return out
}

export function sourceFromUrl(url: string): SourceId {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    if (host === 'x.com' || host === 'twitter.com' || host.endsWith('.x.com')) return 'x'
    if (host.endsWith('linkedin.com')) return 'linkedin'
    if (host.endsWith('instagram.com')) return 'instagram'
    if (host.endsWith('youtube.com') || host === 'youtu.be') return 'youtube'
    if (host.endsWith('reddit.com')) return 'reddit'
    if (host === 'arxiv.org' || host.endsWith('.arxiv.org')) return 'papertok'
  } catch {
    /* texto suelto */
  }
  return 'manual'
}

export function messageOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/key=[^&\s]+/gi, 'key=…')
}

export const LOCKED_SOURCES: { id: SourceId; label: string; note: string }[] = [
  {
    id: 'x',
    label: 'X',
    note: 'No hay feed público gratis. Compartí el post a Mesa o pegá el enlace. Un adapter con token de la API oficial puede enchufarse después.',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    note: 'No hay feed público. Mismo camino: Compartir del sistema, o pegar texto.',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    note: 'No hay feed público. No se scrapea el login. Compartí el reel o pegá el enlace.',
  },
]
