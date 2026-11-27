import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { resolveFeedUrl } from '../shared/feed-allowlist.mjs'
import { fetchAllowedFeed, isRedditShutdownRss, redditRssUrl } from '../shared/fetch-feed.mjs'
import { parseFeed, parseRedditListing } from '../shared/parse-feed.mjs'
import { gapsFromModules, gapsFromRumbo, parseModuleCatalog } from './gaps'
import { statsBySource, votesToCsv } from './exportVotes'
import type { Vote } from './types'

describe('proxy allowlist', () => {
  it('acepta reddit, youtube y arxiv y rechaza el resto', () => {
    expect(resolveFeedUrl('https://www.reddit.com/r/LocalLLaMA/hot.json?limit=5')).toBe(
      'https://www.reddit.com/r/LocalLLaMA/hot.json?limit=5&raw_json=1',
    )
    expect(resolveFeedUrl('https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA')).toContain(
      'channel_id=UCsBjURrPoezykLs9EqgamOA',
    )
    expect(resolveFeedUrl('https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.CL&max_results=5')).toContain(
      'cat%3Acs.AI',
    )
    expect(resolveFeedUrl('https://api.github.com/repos/LautaroVarona/Deprocast')).toBeNull()
    expect(resolveFeedUrl('https://evil.example/r/programming.json')).toBeNull()
    expect(resolveFeedUrl('http://www.reddit.com/r/programming.json')).toBeNull()
    expect(redditRssUrl('https://www.reddit.com/r/LocalLLaMA/hot.json?limit=5&raw_json=1')).toBe(
      'https://www.reddit.com/r/LocalLLaMA/hot.rss?limit=5',
    )
    expect(isRedditShutdownRss(404, '<feed><title>Not Found</title></feed>')).toBe(true)
    expect(isRedditShutdownRss(200, '<feed><entry><title>Post</title></entry></feed>')).toBe(false)
  })

  it('si el JSON de Reddit falla, prueba el RSS público una sola vez', async () => {
    const calls: string[] = []
    const shutdown = '<feed><title>Not Found</title></feed>'
    const rss = '<feed><entry><title>Un post</title><link href="https://www.reddit.com/r/programming/comments/abc/un/"/></entry></feed>'
    const blocked = await fetchAllowedFeed('https://www.reddit.com/r/programming/hot.json?limit=8', async (url) => {
      calls.push(String(url))
      if (String(url).includes('.json')) return mockUpstream(403, '<body class="block">', 'text/html')
      return mockUpstream(404, shutdown, 'application/atom+xml')
    })
    expect(calls).toHaveLength(2)
    expect(calls[1]).toContain('/hot.rss')
    expect(blocked.status).toBe(502)
    expect(JSON.parse(blocked.body).error).toMatch(/403/)
    expect(JSON.parse(blocked.body).error).toMatch(/Not Found/)
    expect(JSON.parse(blocked.body).error).toMatch(/Cola/)

    calls.length = 0
    const recovered = await fetchAllowedFeed('https://www.reddit.com/r/programming/hot.json', async (url) => {
      calls.push(String(url))
      if (String(url).includes('.json')) return mockUpstream(403, '<body>', 'text/html')
      return mockUpstream(200, rss, 'application/atom+xml')
    })
    expect(recovered.status).toBe(200)
    expect(recovered.body).toContain('Un post')

    calls.length = 0
    const limited = await fetchAllowedFeed('https://www.reddit.com/r/programming/hot.json', async (url) => {
      calls.push(String(url))
      return mockUpstream(429, 'slow down', 'text/plain')
    })
    expect(calls).toHaveLength(1)
    expect(limited.status).toBe(429)
    expect(JSON.parse(limited.body).error).toMatch(/429/)
  })
})

function mockUpstream(status: number, body: string, type: string) {
  return {
    status,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? type : null) },
    text: async () => body,
  }
}

describe('feeds', () => {
  it('lee un atom mínimo de YouTube y un listing de Reddit', () => {
    const xml = `<?xml version="1.0"?><feed><entry>
      <yt:videoId>abc123</yt:videoId>
      <title>Un video</title>
      <author><name>Fireship</name></author>
      <published>2026-11-01T00:00:00Z</published>
      <media:description>Hola</media:description>
      <media:thumbnail url="https://i.ytimg.com/vi/abc123/hqdefault.jpg"/>
    </entry></feed>`
    const posts = parseFeed(xml, { source: 'youtube', feedLabel: 'Fireship' })
    expect(posts[0].id).toBe('youtube:abc123')
    expect(posts[0].title).toBe('Un video')
    expect(posts[0].url).toContain('watch?v=abc123')

    const reddit = parseRedditListing(
      JSON.stringify({
        data: {
          children: [
            { data: { id: 'x1', title: 'Post', author: 'ada', permalink: '/r/programming/comments/x1/post/', selftext: 'cuerpo', stickied: false, created_utc: 1700000000 } },
          ],
        },
      }),
      'programming',
    )
    expect(reddit[0].id).toBe('reddit:x1')
    expect(reddit[0].feedLabel).toBe('r/programming')
  })
})

describe('votos', () => {
  it('arma csv y el porcentaje de slop', () => {
    const votes: Vote[] = [
      { id: 'a', source: 'reddit', url: 'https://www.reddit.com/x', text: 'hola, "mundo"', author: 'u/a', vote: 'slop', timestamp: 1 },
      { id: 'b', source: 'reddit', url: 'https://www.reddit.com/y', text: 'bien', author: 'u/b', vote: 'not', timestamp: 2 },
      { id: 'c', source: 'papertok', url: 'https://arxiv.org/abs/1', text: 'paper', author: 'Ada', vote: 'slop', timestamp: 3 },
    ]
    const csv = votesToCsv(votes)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"hola, ""mundo"""')
    const stats = statsBySource(votes)
    expect(stats.total).toBe(3)
    expect(stats.slopPct).toBe(67)
    expect(stats.rows[0].source).toBe('reddit')
  })
})

describe('huecos de Deprocast', () => {
  it('lee estados de rumbo y módulos ausentes', () => {
    const gaps = gapsFromRumbo(`## 6. Huecos\n- Load unpacked pendiente de verdad en una sesión\n## 10. Estado\n\`\`\`\nEl Cofre en Chrome    : [PENDIENTE] load unpacked\nCastillo = único sello: [PARCIAL]\nkernel audio HITL     : [OK]\n\`\`\``)
    expect(gaps.map((gap) => gap.detail)).toContain('Pendiente')
    expect(gaps.map((gap) => gap.detail)).toContain('Parcial')
    expect(gaps.some((gap) => /kernel audio/i.test(gap.title))).toBe(false)
    const modules = parseModuleCatalog(`id: 'finanzas',\n    label: 'Finanzas (ausente)',\n    does: 'Todavía no hay módulo. Hueco a propósito.',\n    files: '—',`)
    expect(gapsFromModules(modules)[0].title).toBe('Finanzas')
  })
})

describe('snapshot', () => {
  it('tiene módulos, commits y ningún email', () => {
    const snap = JSON.parse(readFileSync('public/deprocast-snapshot.json', 'utf8'))
    expect(snap.repo.fullName).toBe('LautaroVarona/Deprocast')
    expect(snap.repo.private).toBe(true)
    expect(snap.modules.length).toBeGreaterThan(20)
    expect(snap.commits.length).toBeGreaterThan(5)
    expect(snap.pulls).toHaveLength(2)
    expect(snap.gaps.length).toBeGreaterThan(5)
    expect(JSON.stringify(snap)).not.toMatch(/@/)
  })
})
