import { useState } from 'react'
import { LOCKED_SOURCES } from '../feeds'
import { channelIdFrom, cleanList } from '../format'
import type { Settings, YoutubeChannel } from '../types'

export function SettingsScreen({
  settings,
  onClose,
  onSave,
}: {
  settings: Settings
  onClose: () => void
  onSave: (next: Settings) => void
}) {
  const [token, setToken] = useState(settings.githubToken)
  const [yt, setYt] = useState(settings.youtubeApiKey)
  const [subs, setSubs] = useState(settings.subreddits.join('\n'))
  const [channels, setChannels] = useState(settings.youtubeChannels.map((ch) => `${ch.id} ${ch.label}`).join('\n'))
  const [cats, setCats] = useState(settings.arxivCategories.join('\n'))
  const [saved, setSaved] = useState(false)

  function save() {
    const next: Settings = {
      ...settings,
      githubToken: token.trim(),
      youtubeApiKey: yt.trim(),
      subreddits: cleanList(subs),
      youtubeChannels: parseChannels(channels),
      arxivCategories: cleanList(cats).map((cat) => (cat.includes('.') ? cat : cat)),
    }
    onSave(next)
    setSaved(true)
  }

  return (
    <div className="sheet" role="dialog" aria-labelledby="ajustes-title">
      <div className="sheet-inner">
        <div className="row spread">
          <div>
            <p className="eyebrow">En el teléfono</p>
            <h2 id="ajustes-title" className="section">Ajustes</h2>
          </div>
          <button className="ghost" onClick={onClose}>Cerrar</button>
        </div>
        <p className="muted">
          Tokens y listas viven en IndexedDB de este navegador. No se commitean y el de GitHub solo viaja a api.github.com.
        </p>

        <label className="field">
          <span>Token de GitHub, solo lectura</span>
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="github_pat_…"
          />
        </label>
        <p className="faint">
          Fine-grained sobre LautaroVarona/Deprocast: Contents, Issues, Pull requests y Metadata, todos en lectura. Sin eso, Deprocast muestra el snapshot.
        </p>

        <label className="field">
          <span>Subreddits, uno por línea</span>
          <textarea value={subs} onChange={(event) => setSubs(event.target.value)} />
        </label>

        <label className="field">
          <span>Canales de YouTube (ID UC… y nombre)</span>
          <textarea value={channels} onChange={(event) => setChannels(event.target.value)} placeholder={'UCsBjURrPoezykLs9EqgamOA Fireship'} />
        </label>
        <p className="faint">El RSS no pide clave. La Data API es opcional y llama directo a googleapis.com.</p>
        <label className="field">
          <span>Clave de YouTube Data API, opcional</span>
          <input type="password" autoComplete="off" value={yt} onChange={(event) => setYt(event.target.value)} />
        </label>

        <label className="field">
          <span>Categorías arXiv para PaperTok</span>
          <textarea value={cats} onChange={(event) => setCats(event.target.value)} />
        </label>
        <p className="faint">
          papertok.app no publica un feed. Estas tarjetas salen de export.arxiv.org, una de las fuentes que PaperTok indexa.
        </p>

        <button className="primary" onClick={save}>Guardar en este teléfono</button>
        {saved ? <p className="note">Guardado. No sale de este aparato.</p> : null}

        <h3>X, LinkedIn, Instagram</h3>
        {LOCKED_SOURCES.map((source) => (
          <article key={source.id} className="note">
            <strong>{source.label}.</strong> {source.note}
          </article>
        ))}
        <p className="faint">
          Después de instalar Mesa, el menú Compartir de Android puede mandar un post a la cola. En Firefox ese destino a veces no aparece; Huawei Browser y Chromium sí.
        </p>
      </div>
    </div>
  )
}

function parseChannels(raw: string): YoutubeChannel[] {
  const out: YoutubeChannel[] = []
  const seen = new Set<string>()
  for (const line of raw.split('\n')) {
    const id = channelIdFrom(line)
    if (!id || seen.has(id)) continue
    seen.add(id)
    const label = line.replace(id, '').replace(/https?:\S+/g, '').replace(/[|]/g, ' ').trim() || id
    out.push({ id, label })
  }
  return out
}
