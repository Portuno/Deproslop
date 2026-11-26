import { writeFileSync } from 'node:fs'
import { fetchAllowedFeed } from '../shared/fetch-feed.mjs'
import { parseFeed } from '../shared/parse-feed.mjs'

const jobs = [
  {
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA',
    source: 'youtube',
    feedLabel: 'Fireship',
  },
  {
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCbfYPyITQ-7l4upoX8nvctg',
    source: 'youtube',
    feedLabel: 'Two Minute Papers',
  },
  {
    url: 'https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.LG&max_results=8&sortBy=submittedDate&sortOrder=descending',
    source: 'papertok',
    feedLabel: 'PaperTok · arXiv',
  },
  {
    url: 'https://www.reddit.com/r/LocalLLaMA/hot.json?limit=6',
    source: 'reddit',
    feedLabel: 'r/LocalLLaMA',
  },
]

const posts = []
const errors = []
for (const job of jobs) {
  const result = await fetchAllowedFeed(job.url)
  if (result.status !== 200 || /^\s*</.test(result.body) && result.body.includes('<html')) {
    errors.push({ source: job.feedLabel, status: result.status, hint: result.body.slice(0, 160) })
    continue
  }
  try {
    if (job.source === 'reddit' && result.body.trim().startsWith('{')) {
      const { parseRedditListing } = await import('../shared/parse-feed.mjs')
      posts.push(...parseRedditListing(result.body, 'LocalLLaMA'))
    } else {
      posts.push(...parseFeed(result.body, { source: job.source, feedLabel: job.feedLabel }))
    }
  } catch (error) {
    errors.push({ source: job.feedLabel, status: result.status, hint: String(error.message || error) })
  }
}

const stamped = posts.map((post, index) => ({
  ...post,
  origin: 'feed',
  addedAt: Date.now() - index,
}))

writeFileSync(
  'public/feed-seed.json',
  JSON.stringify(
    {
      capturedAt: new Date().toISOString(),
      note: 'Semilla de build. Reddit puede faltar si el datacenter está bloqueado; YouTube y arXiv alcanzan para el mazo offline.',
      errors,
      posts: stamped,
    },
    null,
    2,
  ),
)
console.log(`seed posts=${stamped.length} errors=${errors.length}`)
if (errors.length) console.log(JSON.stringify(errors, null, 2))
