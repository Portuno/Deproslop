function decode(value) {
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim()
}

function tagText(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i')
  const match = block.match(re)
  return match ? decode(match[1]) : ''
}

function attr(block, tagName, attrName) {
  const re = new RegExp(`<${tagName}\\b[^>]*\\s${attrName}="([^"]+)"[^>]*/?>`, 'i')
  const match = block.match(re)
  return match ? decode(match[1]) : ''
}

function clip(value, max = 700) {
  const text = String(value || '').trim()
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trim()}…`
}

function blocks(xml) {
  const source = String(xml || '')
  const re = source.includes('<entry') ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi
  return [...source.matchAll(re)].map((match) => match[0])
}

export function parseFeed(xml, meta) {
  const source = meta?.source || 'manual'
  const feedLabel = meta?.feedLabel || source
  return blocks(xml)
    .map((block) => entryToPost(block, source, feedLabel))
    .filter(Boolean)
}

function entryToPost(block, source, feedLabel) {
  const title = tagText(block, 'title')
  if (!title) return null
  const videoId = tagText(block, 'yt:videoId')
  const arxivId = (tagText(block, 'id').match(/arxiv\.org\/abs\/([^\s<]+)/i) || [])[1] || ''
  const category = attr(block, 'arxiv:primary_category', 'term') || attr(block, 'category', 'term')
  const link =
    attr(block, 'link', 'href') ||
    tagText(block, 'link') ||
    (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '')
  const authors = [...block.matchAll(/<name>([\s\S]*?)<\/name>/gi)].map((match) => decode(match[1])).filter(Boolean)
  const author =
    authors.slice(0, 3).join(', ') ||
    tagText(block, 'author') ||
    tagText(block, 'dc:creator') ||
    feedLabel
  const summary =
    tagText(block, 'media:description') ||
    tagText(block, 'summary') ||
    tagText(block, 'description') ||
    ''
  const published = tagText(block, 'published') || tagText(block, 'updated') || tagText(block, 'pubDate')
  const thumb =
    attr(block, 'media:thumbnail', 'url') ||
    (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '')

  let id = tagText(block, 'id') || link || title
  if (source === 'youtube' && videoId) id = `youtube:${videoId}`
  else if (source === 'papertok' && arxivId) id = `arxiv:${arxivId.replace(/v\d+$/i, '')}`
  else if (source === 'reddit') id = `reddit:${id}`
  else id = `${source}:${id}`

  const label = source === 'papertok' && category ? `PaperTok · ${category}` : feedLabel

  return {
    id,
    source,
    author,
    title,
    text: clip(summary),
    url: link,
    thumbnail: thumb || undefined,
    createdAt: published || undefined,
    feedLabel: label,
  }
}

export function parseRedditListing(raw, subreddit) {
  const data = JSON.parse(raw)
  const children = data?.data?.children || []
  return children
    .map((child) => child?.data)
    .filter((post) => post && !post.stickied && post.title)
    .map((post) => {
      const thumb = typeof post.thumbnail === 'string' && post.thumbnail.startsWith('http') ? post.thumbnail : ''
      const preview = post.preview?.images?.[0]?.source?.url
      return {
        id: `reddit:${post.id}`,
        source: 'reddit',
        author: post.author ? `u/${post.author}` : `r/${subreddit}`,
        title: decode(post.title),
        text: clip(decode(post.selftext || '')),
        url: post.permalink ? `https://www.reddit.com${post.permalink}` : post.url,
        thumbnail: thumb || (preview ? decode(preview) : undefined),
        createdAt: post.created_utc ? new Date(post.created_utc * 1000).toISOString() : undefined,
        feedLabel: `r/${subreddit}`,
      }
    })
}

export function parseYoutubeApi(raw, label) {
  const data = JSON.parse(raw)
  return (data.items || [])
    .map((item) => {
      const id = item.id?.videoId
      const snip = item.snippet
      if (!id || !snip?.title) return null
      return {
        id: `youtube:${id}`,
        source: 'youtube',
        author: snip.channelTitle || label,
        title: snip.title,
        text: clip(snip.description || ''),
        url: `https://www.youtube.com/watch?v=${id}`,
        thumbnail: snip.thumbnails?.high?.url || snip.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        createdAt: snip.publishedAt,
        feedLabel: label || snip.channelTitle || 'YouTube',
      }
    })
    .filter(Boolean)
}
