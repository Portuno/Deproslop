import { fetchAllowedFeed } from '../shared/fetch-feed.mjs'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET')
    res.end('GET')
    return
  }
  const raw = typeof req.query?.url === 'string' ? req.query.url : ''
  const result = await fetchAllowedFeed(raw)
  res.statusCode = result.status
  res.setHeader('Content-Type', result.type)
  res.setHeader('Cache-Control', result.status >= 400 ? 'no-store' : 'public, max-age=300')
  res.end(result.body)
}
