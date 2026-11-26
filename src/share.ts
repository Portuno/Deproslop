import { allPosts, putPosts } from './db'
import { sourceFromUrl } from './feeds'
import type { Post, SourceId } from './types'

const LABELS: Record<SourceId, string> = {
  reddit: 'Reddit',
  youtube: 'YouTube',
  arxiv: 'arXiv',
  papertok: 'PaperTok',
  x: 'X',
  linkedin: 'LinkedIn',
  instagram: 'Instagram',
  manual: 'Pegado a mano',
}

export async function consumeShareTarget(): Promise<string | null> {
  if (!location.pathname.startsWith('/compartir')) return null
  const params = new URLSearchParams(location.search)
  const title = params.get('title')?.trim() || ''
  const text = params.get('text')?.trim() || ''
  const explicit = params.get('url')?.trim() || ''
  const url = explicit || findUrl(text) || findUrl(title)
  const note = await enqueueManual({ title, text: stripUrl(text, url), url })
  history.replaceState({}, '', '/?vista=slop')
  return note
}

export async function enqueueManual(input: { title: string; text: string; url: string }): Promise<string | null> {
  const url = input.url.trim()
  const text = input.text.trim()
  const title = input.title.trim()
  if (!url && !text && !title) return null
  const source = url ? sourceFromUrl(url) : 'manual'
  const id = `share:${source}:${url || title || text.slice(0, 80)}`
  const posts = await allPosts()
  const post: Post = {
    id,
    source,
    author: LABELS[source],
    title: title || text.slice(0, 120) || url,
    text,
    url,
    feedLabel: 'Compartido',
    origin: 'manual',
    addedAt: Date.now(),
  }
  await putPosts([post, ...posts.filter((item) => item.id !== id)])
  return 'Entró a la cola.'
}

function findUrl(value: string): string {
  const match = value.match(/https?:\/\/[^\s]+/i)
  return match ? match[0].replace(/[),.;]+$/, '') : ''
}

function stripUrl(text: string, url: string): string {
  if (!url) return text
  return text.replace(url, '').trim()
}
