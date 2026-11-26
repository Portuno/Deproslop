import { gapsFromModules, gapsFromRumbo, parseModuleCatalog, dedupe } from './gaps'
import { loadCachedSnapshot, saveCachedSnapshot } from './db'
import type { DeproArea, DeproCommit, DeproIssue, DeproPull, DeproSnapshot, SnapshotOrigin } from './types'

const OWNER = 'LautaroVarona'
const REPO = 'Deprocast'
const API = 'https://api.github.com'

const AREA_NOTES: Record<string, string> = {
  src: 'UI React. Adentro: aleph, components, hooks, lib, live, services, utils.',
  server: 'API solo en 127.0.0.1. db, routes, services, live WebSocket, prompts.',
  extension: 'El Cofre, Manifest V3: popup, offscreen, service worker. Sin keylogger.',
  shared: 'Tipos y código compartido entre UI, server y extensión.',
  scripts: 'dev y doctor (Node, ffmpeg, yt-dlp).',
  docs: 'Auditoría 11 sep 2026, SLO, restore drill, threat model, OpenAPI.',
  tests: 'Vitest.',
  '.github': 'Workflows.',
  'rumbo.md': 'Brújula del 24 ago 2026: qué hay, qué falta, hacia dónde.',
  'quantomos.md': 'Contrato de etapas proto / pre / sealed y voto 1–12.',
  'v0.7.1.md': 'Describe el 0.6. La auditoría dice no operar con este archivo.',
  'IDA.md': 'El organismo mirándose. No es la Aduana.',
  'README.md': 'Setup local-first. Server en 127.0.0.1. Repo privado, sin LICENSE.',
}

export interface LoadedRepo {
  snapshot: DeproSnapshot
  origin: SnapshotOrigin
  warning?: string
}

export async function loadDeprocast(token: string): Promise<LoadedRepo> {
  try {
    const snapshot = await fetchLive(token.trim())
    await saveCachedSnapshot(snapshot)
    return { snapshot, origin: 'live' }
  } catch (error) {
    const warning = error instanceof Error ? error.message : 'No se pudo leer GitHub.'
    const cached = await loadCachedSnapshot()
    if (cached) return { snapshot: cached, origin: 'cache', warning }
    const bundled = await fetch('/deprocast-snapshot.json').then((res) => {
      if (!res.ok) throw new Error('snapshot')
      return res.json() as Promise<DeproSnapshot>
    })
    return {
      snapshot: bundled,
      origin: 'snapshot',
      warning,
    }
  }
}

async function fetchLive(token: string): Promise<DeproSnapshot> {
  const headers = githubHeaders(token)
  const [repo, commits, issues, pulls, root, modulesFile, rumboFile] = await Promise.all([
    gh<RepoPayload>(`/repos/${OWNER}/${REPO}`, headers),
    gh<CommitPayload[]>(`/repos/${OWNER}/${REPO}/commits?per_page=20`, headers),
    gh<IssuePayload[]>(`/repos/${OWNER}/${REPO}/issues?state=open&per_page=30`, headers),
    gh<PullPayload[]>(`/repos/${OWNER}/${REPO}/pulls?state=open&per_page=20`, headers),
    gh<ContentPayload[]>(`/repos/${OWNER}/${REPO}/contents/?ref=main`, headers),
    gh<ContentFile>(`/repos/${OWNER}/${REPO}/contents/src/lib/deprocast/modules.ts?ref=main`, headers).catch(() => null),
    gh<ContentFile>(`/repos/${OWNER}/${REPO}/contents/rumbo.md?ref=main`, headers).catch(() => null),
  ])

  const modules = modulesFile ? parseModuleCatalog(decodeBase64(modulesFile.content)) : []
  const rumbo = rumboFile ? decodeBase64(rumboFile.content) : ''
  const pureIssues = (issues || []).filter((issue) => !issue.pull_request)
  const gaps = dedupe([
    ...(rumbo ? gapsFromRumbo(rumbo) : []),
    ...gapsFromModules(modules),
    ...pureIssues.map((issue) => ({
      id: `issue:${issue.number}`,
      title: issue.title,
      detail: 'Issue abierto',
      source: `#${issue.number}`,
    })),
    ...(pulls || []).map((pull) => ({
      id: `pr:${pull.number}`,
      title: pull.title,
      detail: pull.draft ? 'Pull request en borrador, sin merge' : 'Pull request abierto, sin merge',
      source: `#${pull.number}`,
    })),
  ])

  const head = commits?.[0]
  return {
    capturedAt: new Date().toISOString(),
    repo: {
      fullName: repo.full_name,
      private: repo.private,
      defaultBranch: repo.default_branch,
      language: repo.language || 'TypeScript',
      pushedAt: repo.pushed_at,
      updatedAt: repo.updated_at,
      description: repo.description || 'App local-first (HITL) para ingesta de audio, Cofre, grafo y respaldos.',
      htmlUrl: repo.html_url,
      openIssuesCount: repo.open_issues_count,
      headSha: head?.sha || repo.default_branch,
      headDate: head?.commit?.author?.date || repo.pushed_at,
    },
    readmeExcerpt: repo.description || '',
    areas: areasFrom(root || []),
    modules,
    commits: (commits || []).map(toCommit),
    issues: pureIssues.map(toIssue),
    pulls: (pulls || []).map(toPull),
    gaps,
  }
}

function areasFrom(entries: ContentPayload[]): DeproArea[] {
  return entries
    .filter((entry) => entry.name !== 'package-lock.json' && entry.name !== 'node_modules' && !entry.name.startsWith('env'))
    .filter((entry) => entry.type === 'dir' || AREA_NOTES[entry.name] || entry.name.endsWith('.md'))
    .slice(0, 24)
    .map((entry) => ({
      path: entry.path,
      kind: entry.type === 'dir' ? 'dir' : 'file',
      note: AREA_NOTES[entry.name] || (entry.type === 'dir' ? 'Carpeta de primer nivel.' : 'Documento en la raíz.'),
    }))
}

function toCommit(commit: CommitPayload): DeproCommit {
  return {
    sha: commit.sha,
    message: (commit.commit?.message || '').split('\n')[0],
    author: commit.commit?.author?.name || commit.author?.login || '—',
    date: commit.commit?.author?.date || '',
    htmlUrl: commit.html_url,
  }
}

function toIssue(issue: IssuePayload): DeproIssue {
  return {
    number: issue.number,
    title: issue.title,
    htmlUrl: issue.html_url,
    updatedAt: issue.updated_at,
    author: issue.user?.login || '—',
  }
}

function toPull(pull: PullPayload): DeproPull {
  return {
    number: pull.number,
    title: pull.title,
    draft: Boolean(pull.draft),
    htmlUrl: pull.html_url,
    updatedAt: pull.updated_at,
    author: pull.user?.login || '—',
  }
}

function githubHeaders(token: string): Headers {
  const headers = new Headers({
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'MesaPWA',
  })
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return headers
}

async function gh<T>(path: string, headers: Headers): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers })
  if (!res.ok) {
    const remaining = res.headers.get('x-ratelimit-remaining')
    let message = `GitHub respondió ${res.status}.`
    try {
      const body = (await res.json()) as { message?: string }
      if (body.message) message = body.message
    } catch {
      /* cuerpo vacío */
    }
    if (res.status === 404) {
      message = tokenPresent(headers)
        ? 'GitHub dice 404. El token no alcanza para ver LautaroVarona/Deprocast, o el repo cambió de nombre.'
        : 'LautaroVarona/Deprocast es privado. Sin token de solo lectura, Mesa usa el snapshot guardado en el teléfono.'
    } else if (res.status === 401) {
      message = 'El token fue rechazado (401). Tiene que ser un fine-grained de solo lectura, no una contraseña.'
    } else if (res.status === 403 && remaining === '0') {
      message = 'Cupo de la API de GitHub agotado. Mesa sigue con lo último que guardó en el teléfono.'
    }
    throw new Error(message)
  }
  return res.json() as Promise<T>
}

function tokenPresent(headers: Headers) {
  return headers.has('Authorization')
}

function decodeBase64(content: string | undefined): string {
  if (!content) return ''
  const binary = atob(content.replace(/\n/g, ''))
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

interface RepoPayload {
  full_name: string
  private: boolean
  default_branch: string
  language: string | null
  pushed_at: string
  updated_at: string
  description: string | null
  html_url: string
  open_issues_count: number
}

interface CommitPayload {
  sha: string
  html_url: string
  commit?: { message?: string; author?: { name?: string; date?: string } }
  author?: { login?: string } | null
}

interface IssuePayload {
  number: number
  title: string
  html_url: string
  updated_at: string
  pull_request?: unknown
  user?: { login?: string }
}

interface PullPayload {
  number: number
  title: string
  draft?: boolean
  html_url: string
  updated_at: string
  user?: { login?: string }
}

interface ContentPayload {
  name: string
  path: string
  type: string
}

interface ContentFile {
  content?: string
  encoding?: string
}
