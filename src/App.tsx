import { useEffect, useState } from 'react'
import { loadSettings, saveSettings } from './db'
import { DeprocastScreen } from './screens/DeprocastScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SlopScreen } from './screens/SlopScreen'
import { consumeShareTarget } from './share'
import type { Settings } from './types'
import { DEFAULT_SETTINGS } from './types'

type Tab = 'deprocast' | 'slop'

export function App() {
  const [tab, setTab] = useState<Tab>('deprocast')
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [ready, setReady] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [shareNote, setShareNote] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [standalone, setStandalone] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)')
    setStandalone(media.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
    void (async () => {
      const stored = await loadSettings()
      setSettings(stored)
      const note = await consumeShareTarget()
      if (note) {
        setShareNote(note)
        setTab('slop')
      } else if (new URLSearchParams(location.search).get('vista') === 'slop') {
        setTab('slop')
      }
      setReady(true)
    })()
    const onOnline = () => setOnline(true)
    const off = () => setOnline(false)
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', off)
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', off)
      window.removeEventListener('beforeinstallprompt', onPrompt)
    }
  }, [])

  async function persist(next: Settings) {
    setSettings(next)
    await saveSettings(next)
    setRefreshKey((value) => value + 1)
  }

  const title = tab === 'deprocast' ? 'Deprocast' : 'Slop Stop'

  return (
    <div className="app">
      {!online ? <div className="offline">Sin red. Lo ya cargado sigue en el teléfono.</div> : null}
      <header className="top">
        <div>
          <p className="eyebrow">Mesa</p>
          <h1>{title}</h1>
        </div>
        <div className="row">
          <button className="icon-btn" aria-label="Actualizar" onClick={() => setRefreshKey((value) => value + 1)}>
            ↻
          </button>
          <button className="icon-btn" aria-label="Ajustes" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(true)}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle cx="3.5" cy="9" r="1.4" fill="currentColor" />
              <circle cx="9" cy="9" r="1.4" fill="currentColor" />
              <circle cx="14.5" cy="9" r="1.4" fill="currentColor" />
            </svg>
          </button>
        </div>
      </header>
      <main className="main">
        {!ready ? <p className="note">Abriendo la mesa…</p> : null}
        {ready && shareNote ? <p className="note">{shareNote}</p> : null}
        {ready && !standalone && !settings.dismissedInstall ? (
          <div className="banner">
            <strong>Instalar en el Huawei.</strong>
            <p>
              En Huawei Browser: menú → Agregar a pantalla de inicio. Abrila desde el ícono, no desde un marcador, para que quede sola y acepte Compartir.
            </p>
            {installEvent ? (
              <button
                className="primary"
                onClick={() => {
                  void installEvent.prompt()
                  setInstallEvent(null)
                }}
              >
                Instalar
              </button>
            ) : null}
            <button className="text-btn" onClick={() => void persist({ ...settings, dismissedInstall: true })}>
              Ocultar
            </button>
          </div>
        ) : null}
        {ready && tab === 'deprocast' ? <DeprocastScreen settings={settings} refreshKey={refreshKey} /> : null}
        {ready && tab === 'slop' ? <SlopScreen settings={settings} refreshKey={refreshKey} /> : null}
      </main>
      <nav className="tabs" aria-label="Secciones">
        <button className="tab" aria-selected={tab === 'deprocast'} onClick={() => setTab('deprocast')}>
          Deprocast
        </button>
        <button className="tab" aria-selected={tab === 'slop'} onClick={() => setTab('slop')}>
          Slop Stop
        </button>
      </nav>
      {settingsOpen ? (
        <SettingsScreen
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSave={(next) => {
            void persist(next)
          }}
        />
      ) : null}
    </div>
  )
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
}
