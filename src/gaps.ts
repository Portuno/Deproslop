import type { DeproModule, Gap } from './types'

export function gapsFromRumbo(markdown: string): Gap[] {
  const gaps: Gap[] = []
  const lines = markdown.split('\n')
  let section = ''
  let inFence = false
  let captureBullets = false

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence
    }
    const heading = line.match(/^#{1,3}\s+(.+)/)
    if (heading && !inFence) {
      section = heading[1].trim()
      captureBullets = /hueco|horizonte a|estado al/i.test(section)
    }

    const status = line.match(/\[(PENDIENTE|PARCIAL|UX-GAP)\]/)
    if (status) {
      const title = line
        .replace(/\[[^\]]+\]/g, '')
        .replace(/^[\s|:-]+/, '')
        .replace(/[:|]\s*$/, '')
        .trim()
      if (title) {
        gaps.push({
          id: `rumbo:${title}`,
          title,
          detail: status[1].replace('PENDIENTE', 'Pendiente').replace('PARCIAL', 'Parcial').replace('UX-GAP', 'Hueco de UX'),
          source: 'rumbo.md',
        })
      }
    }

    if (!inFence && /^-\s+\[[ x]\]/i.test(line) && /\[ \]/.test(line)) {
      const title = line.replace(/^-\s+\[ \]\s*/, '').trim()
      gaps.push({ id: `check:${title}`, title, detail: section || 'Checklist', source: 'checklist' })
    }

    if (captureBullets && !inFence && /^-\s+/.test(line) && !line.includes('[OK]')) {
      const title = line.replace(/^-\s+/, '').trim()
      if (title.length > 8) {
        gaps.push({ id: `bullet:${title}`, title, detail: section, source: 'rumbo.md' })
      }
    }
  }

  return dedupe(gaps)
}

export function gapsFromModules(modules: DeproModule[]): Gap[] {
  return modules
    .filter((mod) => mod.absent || /ausente|hueco/i.test(mod.label) || /todavía no hay módulo/i.test(mod.does))
    .map((mod) => ({
      id: `mod:${mod.id}`,
      title: mod.label.replace(/\s*\(ausente\)\s*/i, ''),
      detail: mod.does,
      source: 'src/lib/deprocast/modules.ts',
    }))
}

export function dedupe(gaps: Gap[]): Gap[] {
  const seen = new Set<string>()
  const out: Gap[] = []
  for (const gap of gaps) {
    const key = gap.title.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(gap)
  }
  return out
}

export function parseModuleCatalog(source: string): DeproModule[] {
  const re = /id:\s*'([^']+)',\s*label:\s*'([^']+)',\s*does:\s*'([^']*)',\s*files:\s*'([^']*)'/g
  const modules: DeproModule[] = []
  for (const match of source.matchAll(re)) {
    const label = match[2]
    const does = match[3]
    modules.push({
      id: match[1],
      label,
      does,
      files: match[4],
      absent: /ausente/i.test(label) || /todavía no hay módulo/i.test(does),
    })
  }
  return modules
}
