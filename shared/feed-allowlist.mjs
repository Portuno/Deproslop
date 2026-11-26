/**
 * Allowlist estricta para el proxy de feeds.
 * Solo GET a Reddit público, RSS de YouTube y la API de arXiv.
 * No reenvía cookies, ni tokens, ni hosts arbitrarios.
 */

const REDDIT_HOSTS = new Set(['www.reddit.com', 'old.reddit.com'])

export function resolveFeedUrl(raw) {
  let url
  try {
    url = new URL(String(raw))
  } catch {
    return null
  }
  if (url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  url.hash = ''

  if (REDDIT_HOSTS.has(url.hostname)) {
    const match = url.pathname.match(
      /^\/r\/([A-Za-z0-9_]{2,30})(?:\/(hot|new|top))?(\.json|\.rss|\/\.rss)?\/?$/,
    )
    if (!match) return null
    const sub = match[1]
    const sort = match[2] || 'hot'
    const kind = (match[3] || '.json').includes('rss') ? 'rss' : 'json'
    const limit = clamp(url.searchParams.get('limit'), 1, 15, 8)
    if (kind === 'rss') {
      return `https://www.reddit.com/r/${sub}/${sort}.rss?limit=${limit}`
    }
    return `https://www.reddit.com/r/${sub}/${sort}.json?limit=${limit}&raw_json=1`
  }

  if (url.hostname === 'www.youtube.com' && url.pathname === '/feeds/videos.xml') {
    const id = url.searchParams.get('channel_id') || ''
    if (!/^UC[\w-]{20,32}$/.test(id)) return null
    return `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`
  }

  if (url.hostname === 'export.arxiv.org' && url.pathname === '/api/query') {
    const query = url.searchParams.get('search_query') || ''
    if (!/^cat:[a-z0-9.-]+( OR cat:[a-z0-9.-]+){0,7}$/i.test(query)) return null
    const max = clamp(url.searchParams.get('max_results'), 1, 20, 10)
    const sortBy = url.searchParams.get('sortBy') === 'lastUpdatedDate' ? 'lastUpdatedDate' : 'submittedDate'
    return `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(query)}&start=0&max_results=${max}&sortBy=${sortBy}&sortOrder=descending`
  }

  return null
}

function clamp(value, min, max, fallback) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}
