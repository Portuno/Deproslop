export type SourceId =
  | 'reddit'
  | 'youtube'
  | 'arxiv'
  | 'papertok'
  | 'x'
  | 'linkedin'
  | 'instagram'
  | 'manual'

export type VoteKind = 'slop' | 'not'

export interface Post {
  id: string
  source: SourceId
  author: string
  title: string
  text: string
  url: string
  thumbnail?: string
  createdAt?: string
  feedLabel: string
  origin: 'feed' | 'manual'
  addedAt: number
}

export interface Vote {
  id: string
  source: SourceId
  url: string
  text: string
  author: string
  vote: VoteKind
  timestamp: number
}

export interface YoutubeChannel {
  id: string
  label: string
}

export interface Settings {
  githubToken: string
  youtubeApiKey: string
  subreddits: string[]
  youtubeChannels: YoutubeChannel[]
  arxivCategories: string[]
  dismissedInstall: boolean
}

export interface DeproModule {
  id: string
  label: string
  does: string
  files: string
  absent?: boolean
}

export interface DeproArea {
  path: string
  kind: 'dir' | 'file'
  note: string
}

export interface DeproCommit {
  sha: string
  message: string
  author: string
  date: string
  htmlUrl: string
}

export interface DeproIssue {
  number: number
  title: string
  htmlUrl: string
  updatedAt: string
  author: string
}

export interface DeproPull {
  number: number
  title: string
  draft: boolean
  htmlUrl: string
  updatedAt: string
  author: string
}

export interface Gap {
  id: string
  title: string
  detail: string
  source: string
}

export interface DeproSnapshot {
  capturedAt: string
  repo: {
    fullName: string
    private: boolean
    defaultBranch: string
    language: string
    pushedAt: string
    updatedAt: string
    description: string
    htmlUrl: string
    openIssuesCount: number
    headSha: string
    headDate: string
  }
  readmeExcerpt: string
  areas: DeproArea[]
  modules: DeproModule[]
  commits: DeproCommit[]
  issues: DeproIssue[]
  pulls: DeproPull[]
  gaps: Gap[]
}

export type SnapshotOrigin = 'live' | 'cache' | 'snapshot'

export const DEFAULT_SETTINGS: Settings = {
  githubToken: '',
  youtubeApiKey: '',
  subreddits: ['LocalLLaMA', 'programming', 'MachineLearning'],
  youtubeChannels: [
    { id: 'UCsBjURrPoezykLs9EqgamOA', label: 'Fireship' },
    { id: 'UCbfYPyITQ-7l4upoX8nvctg', label: 'Two Minute Papers' },
  ],
  arxivCategories: ['cs.AI', 'cs.CL', 'cs.LG'],
  dismissedInstall: false,
}
