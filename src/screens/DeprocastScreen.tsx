import { useEffect, useState } from 'react'
import { commitTitle, formatWhen, shortSha } from '../format'
import { loadDeprocast } from '../github'
import type { DeproSnapshot, Settings, SnapshotOrigin } from '../types'

const PANELS = [
  ['modulos', 'Módulos'],
  ['carpetas', 'Carpetas'],
  ['linea', 'Línea'],
  ['falta', 'Qué falta'],
  ['cambios', 'Cambios'],
] as const

type Panel = (typeof PANELS)[number][0]

export function DeprocastScreen({ settings, refreshKey }: { settings: Settings; refreshKey: number }) {
  const [panel, setPanel] = useState<Panel>(initialPanel())
  const [data, setData] = useState<DeproSnapshot | null>(null)
  const [origin, setOrigin] = useState<SnapshotOrigin>('snapshot')
  const [warning, setWarning] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    loadDeprocast(settings.githubToken)
      .then((result) => {
        if (!alive) return
        setData(result.snapshot)
        setOrigin(result.origin)
        setWarning(result.warning || '')
      })
      .catch((err: unknown) => {
        if (!alive) return
        setError(err instanceof Error ? err.message : 'No se pudo abrir Deprocast.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [settings.githubToken, refreshKey])

  if (loading && !data) {
    return <p className="note">Leyendo LautaroVarona/Deprocast…</p>
  }
  if (error && !data) {
    return (
      <div className="banner warn">
        <strong>No hay datos de Deprocast.</strong>
        <p>{error}</p>
      </div>
    )
  }
  if (!data) return null

  const originLabel = origin === 'live' ? 'En vivo' : origin === 'cache' ? 'Guardado en el teléfono' : 'Snapshot del build'

  return (
    <section>
      <div className="chips" role="tablist" aria-label="Vistas de Deprocast">
        {PANELS.map(([id, label]) => (
          <button key={id} className="chip" role="tab" aria-selected={panel === id} onClick={() => setPanel(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="meta">
        <span className={origin === 'live' ? 'pill live' : 'pill snap'}>{originLabel}</span>
        <span className="pill">{data.repo.private ? 'Repo privado' : 'Repo público'}</span>
        <span className="pill">main {formatWhen(data.repo.headDate)}</span>
        <span className="pill">corte {formatWhen(data.capturedAt)}</span>
        <span className="pill">{data.pulls.length} PR</span>
        <span className="pill">{data.issues.length} issues</span>
      </div>
      {warning ? (
        <div className="banner warn">
          <strong>Sin lectura en vivo.</strong>
          <p>{warning}</p>
        </div>
      ) : null}
      <p className="muted">
        <a className="repo-link" href={data.repo.htmlUrl} target="_blank" rel="noreferrer">
          {data.repo.fullName}
        </a>
        {' · '}
        {data.repo.description}
      </p>

      {panel === 'modulos' ? (
        <div className="stack">
          {data.modules.length === 0 ? <p className="empty">El catálogo no vino en esta lectura.</p> : null}
          {data.modules.map((mod) => (
            <article key={mod.id} className={mod.absent ? 'module absent' : 'module'}>
              <p className="kicker">{mod.absent ? 'Hueco' : mod.id}</p>
              <h3>{mod.label}</h3>
              <p className="muted">{mod.does}</p>
              <p className="files">{mod.files}</p>
            </article>
          ))}
        </div>
      ) : null}

      {panel === 'carpetas' ? (
        <div className="stack">
          {data.areas.map((area) => (
            <article key={area.path} className="module">
              <p className="kicker">{area.kind === 'dir' ? 'Carpeta' : 'Doc'}</p>
              <h3>{area.path}</h3>
              <p className="muted">{area.note}</p>
            </article>
          ))}
        </div>
      ) : null}

      {panel === 'linea' ? (
        <div className="rail">
          {data.commits.map((commit) => (
            <article key={commit.sha} className="commit">
              <p className="kicker">{formatWhen(commit.date)} · {commit.author}</p>
              <h3>{commitTitle(commit.message)}</h3>
              <a href={commit.htmlUrl} target="_blank" rel="noreferrer">
                {shortSha(commit.sha)}
              </a>
            </article>
          ))}
        </div>
      ) : null}

      {panel === 'falta' ? (
        <div className="stack">
          <p className="note">
            Sale de <strong>rumbo.md</strong>, de los módulos marcados ausentes en <strong>modules.ts</strong> y de issues o PR abiertos.
          </p>
          {data.gaps.map((gap) => (
            <article key={gap.id} className="gap">
              <p className="kicker">{gap.source}</p>
              <h3>{gap.title}</h3>
              <p className="muted">{gap.detail}</p>
            </article>
          ))}
        </div>
      ) : null}

      {panel === 'cambios' ? (
        <div className="stack">
          {data.pulls.length === 0 && data.issues.length === 0 ? (
            <p className="empty">No hay issues ni pull requests abiertos.</p>
          ) : null}
          {data.pulls.map((pull) => (
            <article key={pull.number} className="pr">
              <p className="kicker">PR #{pull.number}{pull.draft ? ' · borrador' : ''} · {pull.author}</p>
              <h3>{pull.title}</h3>
              <p className="faint">Actualizado {formatWhen(pull.updatedAt)}</p>
              <a href={pull.htmlUrl} target="_blank" rel="noreferrer">Abrir en GitHub</a>
            </article>
          ))}
          {data.issues.map((issue) => (
            <article key={issue.number} className="pr">
              <p className="kicker">Issue #{issue.number} · {issue.author}</p>
              <h3>{issue.title}</h3>
              <a href={issue.htmlUrl} target="_blank" rel="noreferrer">Abrir en GitHub</a>
            </article>
          ))}
          {data.issues.length === 0 ? (
            <p className="note">No hay issues abiertos que no sean pull requests. Lo que falta está en la pestaña Qué falta.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function initialPanel(): Panel {
  const value = new URLSearchParams(location.search).get('panel')
  return PANELS.some(([id]) => id === value) ? (value as Panel) : 'modulos'
}
