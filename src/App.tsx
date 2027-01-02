import { useCallback, useEffect, useState } from 'react'
import { Heart, Search, Settings2, X } from 'lucide-react'
import { ZephyrIcon } from './shared/components/ZephyrIcon'
import { UpdatePrompt } from './shared/components/UpdatePrompt'
import type { Settings } from './types'
import { StoreView } from './features/store/StoreView'
import { SettingsView } from './features/settings/SettingsView'
import { DEFAULT_SETTINGS, urls } from './lib/config'

type View = 'search' | 'wishlist'

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [ready, setReady] = useState(false)
  const [rates, setRates] = useState<Record<string, number> | null>(null)
  const [view, setView] = useState<View>('search')
  const [wishCount, setWishCount] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    window.steamVault.getSettings().then((res) => {
      if (res.ok && res.data) setSettings(res.data)
      setReady(true)
    })
    window.steamVault.getExchangeRates().then((res) => {
      if (res.ok && res.data) setRates(res.data)
    })
  }, [])

  const saveSettings = useCallback(async (patch: Partial<Settings>) => {
    const res = await window.steamVault.saveSettings(patch)
    if (res.ok && res.data) {
      setSettings(res.data)
      return
    }
    throw new Error(res.error || '保存设置失败')
  }, [])

  useEffect(() => {
    if (!settingsOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSettingsOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [settingsOpen])

  return (
    <div className={`app theme-${settings.theme}`}>
      <div className="aurora-bg">
        <div className="aurora-blob b1" />
        <div className="aurora-blob b2" />
        <div className="aurora-blob b3" />
        <div className="aurora-grain" />
      </div>

      {!ready ? (
        <div className="boot-screen"><div className="boot-logo"><ZephyrIcon size={52} /></div><div className="boot-spinner" /></div>
      ) : (
        <div className="app-shell">
          <header className="topbar">
            <button
              className="topbar-brand brand-link"
              onClick={() => window.steamVault.openExternal(urls.projectHome())}
              title="通官"
              aria-label="通官"
            >
              <span className="brand-logo"><ZephyrIcon size={30} src="./brand-q.png" /></span>
            </button>
            <nav className="topbar-nav">
              <button
                className={`topbar-tab ${view === 'search' ? 'active' : ''}`}
                onClick={() => setView('search')}
              >
                <Search size={15} /> 商店
              </button>
              <button
                className={`topbar-tab ${view === 'wishlist' ? 'active' : ''}`}
                onClick={() => setView('wishlist')}
                title="Steam 账号愿望单"
              >
                <Heart size={15} fill={view === 'wishlist' ? 'currentColor' : 'none'} /> 愿望单
                <span className="tab-count">{wishCount > 0 ? wishCount : ''}</span>
              </button>
            </nav>
            <UpdatePrompt />
            <button
              className={`topbar-icon ${settingsOpen ? 'active' : ''}`}
              onClick={() => setSettingsOpen(true)}
              title="设置"
              aria-label="设置"
            >
              <Settings2 size={18} />
            </button>
          </header>

          <main className="workspace">
            <StoreView
              view={view}
              onViewChange={setView}
              onWishlistCount={setWishCount}
              cc={settings.cc}
              lang={settings.lang}
              showMedia={settings.showMedia}
              targetCurrency={settings.targetCurrency}
              rates={rates}
              shortcutDisabled={settingsOpen}
            />
          </main>

          {settingsOpen && (
            <div className="settings-overlay" onClick={() => setSettingsOpen(false)}>
              <div className="settings-dialog glass" onClick={(e) => e.stopPropagation()}>
                <button className="settings-close" onClick={() => setSettingsOpen(false)} aria-label="关闭设置"><X size={18} /></button>
                <SettingsView settings={settings} onSave={saveSettings} embedded />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
