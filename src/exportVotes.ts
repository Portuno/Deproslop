import type { SourceId, Vote } from './types'

export function votesToCsv(votes: Vote[]): string {
  const header = ['id', 'source', 'url', 'vote', 'timestamp', 'author', 'text']
  const lines = votes.map((vote) =>
    [vote.id, vote.source, vote.url, vote.vote, new Date(vote.timestamp).toISOString(), vote.author, vote.text].map(csvCell).join(','),
  )
  return `\uFEFF${[header.join(','), ...lines].join('\n')}\n`
}

function csvCell(value: string | number): string {
  const text = String(value ?? '')
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

export interface SourceStat {
  source: SourceId
  total: number
  slop: number
  keep: number
  slopPct: number
}

export function statsBySource(votes: Vote[]): { total: number; slop: number; slopPct: number; rows: SourceStat[] } {
  const map = new Map<SourceId, SourceStat>()
  for (const vote of votes) {
    const row = map.get(vote.source) || { source: vote.source, total: 0, slop: 0, keep: 0, slopPct: 0 }
    row.total += 1
    if (vote.vote === 'slop') row.slop += 1
    else row.keep += 1
    map.set(vote.source, row)
  }
  const rows = [...map.values()]
    .map((row) => ({ ...row, slopPct: row.total ? Math.round((row.slop / row.total) * 100) : 0 }))
    .sort((a, b) => b.total - a.total)
  const total = votes.length
  const slop = votes.filter((vote) => vote.vote === 'slop').length
  return { total, slop, slopPct: total ? Math.round((slop / total) * 100) : 0, rows }
}
