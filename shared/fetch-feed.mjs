import { resolveFeedUrl } from './feed-allowlist.mjs'

const UA = 'MesaPWA/1.0 (personal feed reader; Huawei PWA; +https://github.com/LautaroVarona)'

export async function fetchAllowedFeed(rawUrl) {
  const target = resolveFeedUrl(rawUrl)
  if (!target) {
    return {
      status: 400,
      type: 'application/json; charset=utf-8',
      body: JSON.stringify({ error: 'URL no permitida. Solo Reddit, RSS de YouTube y arXiv.' }),
    }
  }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 12000)
  try {
    const upstream = await fetch(target, {
      method: 'GET',
      redirect: 'manual',
      signal: ctrl.signal,
      headers: {
        'User-Agent': UA,
        Accept: 'application/json, application/atom+xml, application/rss+xml, text/xml, */*',
      },
    })
    if (upstream.status >= 300 && upstream.status < 400) {
      return {
        status: 502,
        type: 'application/json; charset=utf-8',
        body: JSON.stringify({ error: 'La fuente respondió con una redirección y no la seguimos.' }),
      }
    }
    const body = await upstream.text()
    const type = upstream.headers.get('content-type') || 'text/plain; charset=utf-8'
    const head = body.slice(0, 500)
    const looksHtml = /<\s*!doctype html|<\s*html|<\s*body/i.test(head)
    if (looksHtml || (upstream.status >= 400 && type.includes('text/html'))) {
      const why =
        upstream.status === 403 || upstream.status === 429
          ? `La fuente respondió ${upstream.status}. Reddit suele rechazar IPs de datacenter. No es un muro de login: el mismo RSS, desde otra red, puede andar.`
          : `La fuente respondió ${upstream.status} con HTML, no con el feed.`
      return {
        status: upstream.status || 502,
        type: 'application/json; charset=utf-8',
        body: JSON.stringify({ error: why }),
      }
    }
    return { status: upstream.status, type, body }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'falló el fetch'
    return {
      status: 502,
      type: 'application/json; charset=utf-8',
      body: JSON.stringify({ error: `No se pudo leer la fuente (${message}).` }),
    }
  } finally {
    clearTimeout(timer)
  }
}
