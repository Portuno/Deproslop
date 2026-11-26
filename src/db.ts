import { openDB, type IDBPDatabase } from 'idb'
import { DEFAULT_SETTINGS, type DeproSnapshot, type Post, type Settings, type Vote } from './types'

type StoreName = 'settings' | 'votes' | 'posts' | 'deprocast'

let dbPromise: Promise<IDBPDatabase> | null = null
const memory = {
  settings: null as Settings | null,
  votes: new Map<string, Vote>(),
  posts: new Map<string, Post>(),
  deprocast: null as DeproSnapshot | null,
}
let useMemory = false

function db() {
  if (!dbPromise) {
    dbPromise = openDB('mesa', 1, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('settings')) database.createObjectStore('settings')
        if (!database.objectStoreNames.contains('votes')) database.createObjectStore('votes', { keyPath: 'id' })
        if (!database.objectStoreNames.contains('posts')) database.createObjectStore('posts', { keyPath: 'id' })
        if (!database.objectStoreNames.contains('deprocast')) database.createObjectStore('deprocast')
      },
    }).catch((error) => {
      useMemory = true
      console.warn('IndexedDB no disponible, esta sesión queda solo en memoria.', error)
      throw error
    })
  }
  return dbPromise
}

async function withStore<T>(fallback: T, run: (database: IDBPDatabase) => Promise<T>): Promise<T> {
  if (useMemory) return fallback
  try {
    return await run(await db())
  } catch {
    useMemory = true
    return fallback
  }
}

export async function loadSettings(): Promise<Settings> {
  const stored = await withStore(memory.settings, (database) => database.get('settings', 'app'))
  return { ...DEFAULT_SETTINGS, ...(stored || {}) }
}

export async function saveSettings(settings: Settings): Promise<void> {
  memory.settings = settings
  await withStore(undefined, (database) => database.put('settings' as StoreName, settings, 'app'))
}

export async function allVotes(): Promise<Vote[]> {
  const rows = await withStore([...memory.votes.values()], (database) => database.getAll('votes'))
  return rows.sort((a, b) => b.timestamp - a.timestamp)
}

export async function putVote(vote: Vote): Promise<void> {
  memory.votes.set(vote.id, vote)
  await withStore(undefined, (database) => database.put('votes', vote))
}

export async function deleteVote(id: string): Promise<void> {
  memory.votes.delete(id)
  await withStore(undefined, (database) => database.delete('votes', id))
}

export async function allPosts(): Promise<Post[]> {
  const rows = await withStore([...memory.posts.values()], (database) => database.getAll('posts'))
  return rows.sort((a, b) => b.addedAt - a.addedAt)
}

export async function putPosts(posts: Post[]): Promise<void> {
  memory.posts = new Map(posts.map((post) => [post.id, post]))
  await withStore(undefined, async (database) => {
    const tx = database.transaction('posts', 'readwrite')
    await tx.store.clear()
    await Promise.all(posts.map((post) => tx.store.put(post)))
    await tx.done
  })
}

export async function loadCachedSnapshot(): Promise<DeproSnapshot | null> {
  return withStore(memory.deprocast, (database) => database.get('deprocast', 'latest'))
}

export async function saveCachedSnapshot(snapshot: DeproSnapshot): Promise<void> {
  memory.deprocast = snapshot
  await withStore(undefined, (database) => database.put('deprocast', snapshot, 'latest'))
}
