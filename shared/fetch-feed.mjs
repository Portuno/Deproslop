import { resolveFeedUrl } from './feed-allowlist.mjs'

const UA = 'Mesa/1.0 (lector personal de feeds públicos; +https://github.com/Portuno/Deproslop)'

export function redditRssUrl(target) {
  let url
  try {
    url = new URL(target)
  } catch {
    return null
  }
  if (url.hostname !== 'www.reddit.com' || !url.pathname.endsWith('.json')) return null
  url.pathname = url.pathname.replace(/\.json$/, '.rss')
  url.searchParams.delete('raw_json')
  return url.toString()
}

export function isRedditShutdownRss(status, body) {
  const text = String(body || '')
  if (/<entry\b|<item\b/i.test(text)) return false
  return Number(status) === 404 && /<title>\s*Not Found\s*<\/title>/i.test(text)
}

function looksHtml(body, type) {
  const head = String(body || '').slice(0, 500)
  return /<\s*!doctype html|<\s*html|<\s*body/i.test(head) || String(type || '').includes('text/html')
}

function jsonError(status, error) {
  return {
    status,
    type: 'application/json; charset=utf-8',
    body: JSON.stringify({ error }),
  }
}

function redditRefusal(jsonStatus, rssStatus, rssBody) {
  const parts = []
  if (jsonStatus === 403) {
    parts.push('El JSON público de Reddit respondió 403: desde una IP de datacenter no lo entrega.')
  } else if (jsonStatus) {
    parts.push(`El JSON público de Reddit respondió ${jsonStatus}.`)
  }
  if (rssStatus && isRedditShutdownRss(rssStatus, rssBody)) {
    parts.push('El RSS público (.rss) devuelve un feed vacío titulado “Not Found”. Reddit apagó esos feeds el 13 de noviembre de 2026.')
  } else if (rssStatus === 403) {
    parts.push('El RSS público (.rss) también respondió 403.')
  } else if (rssStatus) {
    parts.push(`El RSS público (.rss) respondió ${rssStatus}.`)
  }
  parts.push('Mesa no usa login, captcha ni claves. YouTube y arXiv siguen. Para un post de Reddit, compartilo a Mesa o pegalo en Cola.')
  return parts.join(' ')
}

async function readUpstream(target, fetcher) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 12000)
  try {
    const upstream = await fetcher(target, {
      method: 'GET',
      redirect: 'manual',
      signal: ctrl.signal,
      headers: {
        'User-Agent': UA,
        Accept: 'application/json, application/atom+xml, application/rss+xml, text/xml, */*',
      },
    })
    const body = await upstream.text()
    const type = upstream.headers?.get?.('content-type') || 'text/plain; charset=utf-8'
    return { status: upstream.status, type, body }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'falló el fetch'
    return { failure: `No se pudo leer la fuente (${message}).` }
  } finally {
    clearTimeout(timer)
  }
}

function unusable(res) {
  if (!res || res.failure) return true
  if (res.status >= 400) return true
  if (looksHtml(res.body, res.type)) return true
  if (isRedditShutdownRss(res.status, res.body)) return true
  return false
}

export async function fetchAllowedFeed(rawUrl, fetcher = fetch) {
  const target = resolveFeedUrl(rawUrl)
  if (!target) {
    return jsonError(400, 'URL no permitida. Solo Reddit, RSS de YouTube y arXiv.')
  }

  const first = await readUpstream(target, fetcher)
  if (first.failure) return jsonError(502, first.failure)
  if (first.status >= 300 && first.status < 400) {
    return jsonError(502, 'La fuente respondió con una redirección y no la seguimos.')
  }

  const reddit = target.startsWith('https://www.reddit.com/')
  if (reddit && first.status === 429) {
    return jsonError(
      429,
      'Reddit limitó las consultas (429). Mesa no reintenta para no insistir. Esperá un minuto y actualizá. YouTube y arXiv siguen.',
    )
  }

  const rssUrl = redditRssUrl(target)
  if (rssUrl && unusable(first)) {
    const second = await readUpstream(rssUrl, fetcher)
    if (second.failure) return jsonError(502, redditRefusal(first.status, null, ''))
    if (second.status === 429) {
      return jsonError(
        429,
        `El JSON público de Reddit respondió ${first.status}. El RSS público devolvió 429 y Mesa no insiste. YouTube y arXiv siguen. Para un post de Reddit, compartilo a Mesa o pegalo en Cola.`,
      )
    }
    if (second.status >= 300 && second.status < 400) {
      return jsonError(502, redditRefusal(first.status, second.status, second.body))
    }
    if (!unusable(second)) return { status: second.status, type: second.type, body: second.body }
    return jsonError(502, redditRefusal(first.status, second.status, second.body))
  }

  if (reddit && unusable(first)) {
    return jsonError(502, redditRefusal(null, first.status, first.body))
  }

  if (looksHtml(first.body, first.type)) {
    const why =
      first.status === 403 || first.status === 429
        ? `La fuente respondió ${first.status}.`
        : `La fuente respondió ${first.status} con HTML, no con el feed.`
    return jsonError(first.status || 502, why)
  }

  if (first.status >= 400) return jsonError(first.status, `La fuente respondió ${first.status}.`)
  return { status: first.status, type: first.type, body: first.body }
}
