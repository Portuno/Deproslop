export function formatWhen(iso: string | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

export function formatTime(iso: string | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(date)
}

export function commitTitle(message: string): string {
  const text = message.trim()
  if (!text || text === '?') return 'Sin mensaje de commit'
  return text
}

export function shortSha(sha: string): string {
  return sha.slice(0, 7)
}

export function downloadFile(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function channelIdFrom(input: string): string | null {
  const text = input.trim()
  if (/^UC[\w-]{20,32}$/.test(text)) return text
  const match = text.match(/channel\/(UC[\w-]{20,32})/) || text.match(/channel_id=(UC[\w-]{20,32})/)
  return match?.[1] || null
}

export function cleanList(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(/[\s,]+/)) {
    const item = part.trim().replace(/^r\//i, '')
    if (!/^[A-Za-z0-9._-]{2,40}$/.test(item)) continue
    const key = item.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}
