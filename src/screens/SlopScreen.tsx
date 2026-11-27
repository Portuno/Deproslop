import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { allPosts, allVotes, deleteVote, putPosts, putVote } from '../db'
import { statsBySource, votesToCsv } from '../exportVotes'
import { loadFeeds, loadSeed, messageOf } from '../feeds'
import { downloadFile, formatWhen } from '../format'
import { enqueueManual } from '../share'
import type { Post, Settings, SourceId, Vote, VoteKind } from '../types'

const PANELS = [
  ['votar', 'Votar'],
  ['cola', 'Cola'],
  ['cifras', 'Cifras'],
] as const
type Panel = (typeof PANELS)[number][0]

const MARK: Record<SourceId, string> = {
  reddit: 'R',
  youtube: 'Y',
  arxiv: 'A',
  papertok: 'P',
  x: 'X',
  linkedin: 'in',
  instagram: 'Ig',
  manual: '+',
}

export function SlopScreen({ settings, refreshKey }: { settings: Settings; refreshKey: number }) {
  const [panel, setPanel] = useState<Panel>(initialPanel())
  const [deck, setDeck] = useState<Post[]>([])
  const [votes, setVotes] = useState<Vote[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [drag, setDrag] = useState(0)
  const [leaving, setLeaving] = useState<VoteKind | null>(null)
  const [paste, setPaste] = useState('')
  const [note, setNote] = useState('')
  const startX = useRef<number | null>(null)
  const busy = useRef(false)

  async function hydrate(nextSettings: Settings, force: boolean) {
    setLoading(true)
    const [storedPosts, storedVotes] = await Promise.all([allPosts(), allVotes()])
    const voted = new Set(storedVotes.map((vote) => vote.id))
    const manual = storedPosts.filter((post) => post.origin === 'manual' && !voted.has(post.id))
    let feed = storedPosts.filter((post) => post.origin !== 'manual' && !voted.has(post.id))
    const problems: string[] = []
    if (force || feed.length === 0) {
      try {
        if (navigator.onLine) {
          const report = await loadFeeds(nextSettings)
          problems.push(...report.errors)
          if (report.posts.length) {
            feed = report.posts.filter((post) => !voted.has(post.id))
          }
        } else {
          problems.push('Sin red: se muestra lo último que ya estaba en el teléfono.')
        }
      } catch (error) {
        problems.push(messageOf(error))
      }
    }
    if (feed.length === 0 && manual.length === 0) {
      const seed = await loadSeed()
      feed = seed.filter((post) => !voted.has(post.id))
      if (feed.length) problems.push('Mostrando la semilla guardada en el build (YouTube y arXiv).')
    }
    const next = [...manual, ...feed.filter((post) => !manual.some((item) => item.id === post.id))]
    await putPosts([...manual, ...feed])
    setDeck(next)
    setVotes(storedVotes)
    setErrors(problems)
    setLoading(false)
  }

  useEffect(() => {
    void hydrate(settings, true)
    // refreshKey y settings disparan una recarga real
  }, [settings, refreshKey])

  const top = deck[0]
  const stats = useMemo(() => statsBySource(votes), [votes])

  async function vote(kind: VoteKind) {
    if (!top || busy.current) return
    busy.current = true
    setLeaving(kind)
    const record: Vote = {
      id: top.id,
      source: top.source,
      url: top.url,
      author: top.author,
      text: `${top.title}\n\n${top.text}`.trim(),
      vote: kind,
      timestamp: Date.now(),
    }
    await putVote(record)
    window.setTimeout(() => {
      setVotes((current) => [record, ...current.filter((item) => item.id !== record.id)])
      setDeck((current) => current.slice(1))
      setLeaving(null)
      setDrag(0)
      busy.current = false
    }, 180)
  }

  async function undo() {
    const last = votes[0]
    if (!last || busy.current) return
    await deleteVote(last.id)
    const posts = await allPosts()
    const restored = posts.find((post) => post.id === last.id) || postFromVote(last)
    setVotes((current) => current.filter((item) => item.id !== last.id))
    setDeck((current) => [restored, ...current.filter((item) => item.id !== restored.id)])
  }

  function onPointerDown(event: ReactPointerEvent) {
    if (leaving) return
    startX.current = event.clientX
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function onPointerMove(event: ReactPointerEvent) {
    if (startX.current == null) return
    setDrag(event.clientX - startX.current)
  }
  function onPointerUp() {
    if (startX.current == null) return
    const dx = drag
    startX.current = null
    if (dx > 96) void vote('not')
    else if (dx < -96) void vote('slop')
    else setDrag(0)
  }

  async function pasteIn() {
    const url = (paste.match(/https?:\/\/[^\s]+/) || [''])[0]
    const text = paste.replace(url, '').trim()
    const result = await enqueueManual({ title: '', text, url })
    if (!result) {
      setNote('Pegá un enlace o un texto.')
      return
    }
    setPaste('')
    setNote(result)
    setPanel('votar')
    await hydrate(settings, false)
  }

  const shift = leaving === 'slop' ? -520 : leaving === 'not' ? 520 : drag
  const rot = Math.max(-12, Math.min(12, shift / 18))

  const notices = summarizeErrors(errors)

  return (
    <section className={panel === 'votar' ? 'slop-fit' : undefined}>
      <div className="chips" role="tablist" aria-label="Slop Stop">
        {PANELS.map(([id, label]) => (
          <button key={id} className="chip" role="tab" aria-selected={panel === id} onClick={() => setPanel(id)}>
            {label}
            {id === 'cola' ? ` ${deck.length}` : ''}
          </button>
        ))}
      </div>

      {panel === 'votar' ? (
        <>
          {loading && !top ? <p className="note">Armando el mazo…</p> : null}
          {notices.length ? (
            <div className="banner warn" role="status">
              {notices.map((error) => (
                <Notice key={error} text={error} />
              ))}
            </div>
          ) : null}
          {top ? (
            <>
              <div className="swipe-stage">
                {deck[1] ? <article className="swipe-card peek" aria-hidden="true" /> : null}
                <article
                  className="swipe-card"
                  style={{ transform: `translateX(${shift}px) rotate(${rot}deg)` }}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                >
                  <div className="stamp slop" style={{ opacity: Math.min(1, Math.max(0, -shift) / 120) }}>Slop</div>
                  <div className="stamp keep" style={{ opacity: Math.min(1, Math.max(0, shift) / 120) }}>No</div>
                  <div className="card-top">
                    <div className="source-mark">
                      <span className="mark" aria-hidden="true">{MARK[top.source]}</span>
                      <span>{top.feedLabel}</span>
                    </div>
                    <span className="faint">{formatWhen(top.createdAt)}</span>
                  </div>
                  <h2 className="card-title">{top.title}</h2>
                  <p className="faint">{top.author}</p>
                  {top.thumbnail ? <img className="thumb" alt="" src={top.thumbnail} referrerPolicy="no-referrer" /> : null}
                  {top.text ? (
                    <p className="card-text" onPointerDown={(event) => event.stopPropagation()}>
                      {top.text}
                    </p>
                  ) : null}
                  {top.url ? (
                    <a href={top.url} target="_blank" rel="noreferrer" onPointerDown={(event) => event.stopPropagation()}>
                      Abrir original
                    </a>
                  ) : null}
                </article>
              </div>
              <div className="vote-actions">
                <button className="vote slop" onClick={() => void vote('slop')}>Slop</button>
                <button className="ghost" aria-label="Deshacer último voto" onClick={() => void undo()} disabled={!votes.length}>
                  ↺
                </button>
                <button className="vote keep" onClick={() => void vote('not')}>No</button>
              </div>
              <p className="faint">Izquierda, slop. Derecha, no. Los votos quedan en este teléfono.</p>
            </>
          ) : (
            <div className="empty">
              <h2>Cola vacía</h2>
              <p className="muted">Actualizá las fuentes en Ajustes, o pegá un post de X, LinkedIn o Instagram.</p>
            </div>
          )}
        </>
      ) : null}

      {panel === 'cola' ? (
        <div className="stack">
          <label className="field">
            <span>Pegar enlace o texto</span>
            <textarea value={paste} onChange={(event) => setPaste(event.target.value)} placeholder="https://…" />
          </label>
          <button className="primary" onClick={() => void pasteIn()}>Sumar a la cola</button>
          {note ? <p className="note">{note}</p> : null}
          {deck.length === 0 ? <p className="empty">Nada esperando voto.</p> : null}
          {deck.map((post) => (
            <article key={post.id} className="queue-item">
              <p className="kicker">{post.feedLabel} · {post.author}</p>
              <h3>{post.title}</h3>
            </article>
          ))}
        </div>
      ) : null}

      {panel === 'cifras' ? (
        <div>
          <div className="stats-hero">
            <p>Slop</p>
            <strong>{stats.total ? `${stats.slopPct}%` : '—'}</strong>
            <p>{stats.slop} de {stats.total} votos</p>
          </div>
          <div className="stack">
            {stats.rows.length === 0 ? <p className="empty">Todavía no votaste.</p> : null}
            {stats.rows.map((row) => (
              <article key={row.source} className="stat">
                <div className="row spread">
                  <strong>{row.source}</strong>
                  <span>{row.slopPct}% slop · {row.total}</span>
                </div>
                <div className="bar" aria-hidden="true"><span style={{ width: `${row.slopPct}%` }} /></div>
              </article>
            ))}
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button
              className="ghost"
              disabled={!votes.length}
              onClick={() => downloadFile(`slop-stop-${Date.now()}.json`, JSON.stringify(votes, null, 2), 'application/json')}
            >
              JSON
            </button>
            <button className="ghost" disabled={!votes.length} onClick={() => downloadFile(`slop-stop-${Date.now()}.csv`, votesToCsv(votes), 'text/csv')}>
              CSV
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function summarizeErrors(errors: string[]): string[] {
  const reddit = errors.filter((error) => error.startsWith('Reddit'))
  const rest = errors.filter((error) => !error.startsWith('Reddit'))
  const out: string[] = []
  if (reddit.length) {
    const detail = reddit[0].replace(/^Reddit r\/[^:]+:\s*/, '')
    out.push(detail)
  }
  return [...out, ...rest].slice(0, 3)
}

function Notice({ text }: { text: string }) {
  const split = text.indexOf('. ')
  if (split < 0) return <p>{text}</p>
  return (
    <p>
      <strong>{text.slice(0, split + 1)}</strong> {text.slice(split + 2)}
    </p>
  )
}

function postFromVote(vote: Vote): Post {
  const [title, ...rest] = vote.text.split('\n\n')
  return {
    id: vote.id,
    source: vote.source,
    author: vote.author,
    title: title || vote.text,
    text: rest.join('\n\n'),
    url: vote.url,
    feedLabel: vote.source,
    origin: 'manual',
    addedAt: vote.timestamp,
  }
}

function initialPanel(): Panel {
  const value = new URLSearchParams(location.search).get('panel')
  return PANELS.some(([id]) => id === value) ? (value as Panel) : 'votar'
}
