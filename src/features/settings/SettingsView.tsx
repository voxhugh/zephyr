import { useEffect, useState } from 'react'
import {
  Settings2, UserRound, Globe2, Wifi, Check, Loader2,
} from 'lucide-react'
import type { Settings, DetectedAccount } from '../../types'

interface Props {
  settings: Settings
  onSave: (s: Partial<Settings>) => Promise<void>
  embedded?: boolean
}

export function SettingsView({ settings, onSave, embedded = false }: Props) {
  const [form, setForm] = useState<Settings>(settings)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [detected, setDetected] = useState<DetectedAccount[]>([])
  const [detecting, setDetecting] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<{ state: string; message: string; version?: string; percent?: number }>({ state: 'idle', message: '尚未检查更新' })
  const [updateBusy, setUpdateBusy] = useState(false)

  useEffect(() => { setForm(settings) }, [settings])

  useEffect(() => {
    let active = true
    setDetecting(true)
    window.steamVault.detectSteamId()
      .then((res) => {
        if (active && res.ok && res.data) setDetected(res.data)
      })
      .catch(() => {
        if (active) setDetected([])
      })
      .finally(() => {
        if (active) setDetecting(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    window.steamVault.getUpdateStatus().then(res => { if (active && res.ok && res.data) setUpdateStatus(res.data) })
    const unsubscribe = window.steamVault.onUpdateStatus(status => { if (active) setUpdateStatus(status) })
    return () => { active = false; unsubscribe() }
  }, [])

  const checkUpdates = async () => {
    if (updateBusy) return
    setUpdateBusy(true)
    try {
      const res = await window.steamVault.checkForUpdates()
      if (!res.ok) setUpdateStatus({ state: 'error', message: res.error || '检查更新失败' })
      else if (res.data) setUpdateStatus(res.data)
    } finally { setUpdateBusy(false) }
  }

  const downloadUpdate = async () => {
    if (updateBusy) return
    setUpdateBusy(true)
    try {
      const res = await window.steamVault.downloadUpdate()
      if (!res.ok) setUpdateStatus({ state: 'error', message: res.error || '下载更新失败' })
      else if (res.data) setUpdateStatus(res.data)
    } finally { setUpdateBusy(false) }
  }

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setSaved(false)
  }

  const save = async () => {
    if (saving) return
    setSaving(true)
    setSaveError('')
    try {
      await onSave(form)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (error) {
      setSaved(false)
      setSaveError(error instanceof Error ? error.message : '保存设置失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`view settings-view ${embedded ? 'embedded' : ''}`}>
      {!embedded && (
        <div className="view-head">
          <div className="head-title">
            <div className="head-icon settings"><Settings2 size={22} /></div>
            <div><h1>设置</h1></div>
          </div>
        </div>
      )}

      <div className="settings-scroll">
        {embedded && <h2 className="settings-title">设置</h2>}
        <section className="settings-section glass">
          <div className="section-head"><UserRound size={18} /><div><h2>愿望单账号</h2><p>读取公开愿望单</p></div></div>

          <div className="field">
            <label>Steam ID 64</label>
            <div className="input-row">
              <input
                value={form.steamId}
                onChange={(e) => update('steamId', e.target.value.trim())}
                placeholder="76561198..."
                spellCheck={false}
              />
              {detected.length > 0 && !form.steamId && (
                <button className="inline-btn" onClick={() => update('steamId', detected[0].steamId)}>使用检测到的</button>
              )}
            </div>
            <div className="field-hint">
              {detecting ? (
                <><Loader2 size={12} className="spin" /> 检测本机账号…</>
              ) : detected.length > 0 ? (
                <>检测到：{detected.slice(0, 3).map((d, i) => (
                  <button key={i} className="detected-chip" onClick={() => update('steamId', d.steamId)}>
                    {d.accountName || d.steamId} <small>{d.steamId}</small>
                  </button>
                ))}</>
              ) : (
                <>未检测到，可在个人资料页查看 Steam ID</>
              )}
            </div>
          </div>
        </section>

        <section className="settings-section glass">
          <div className="section-head"><Wifi size={18} /><div><h2>网络与区域</h2><p>代理与价格区域</p></div></div>

          <div className="field">
            <label>代理模式</label>
            <div className="segment-control">
              {([['system', '跟随系统'], ['custom', '自定义']] as const).map(([v, label]) => (
                <button key={v} className={form.proxy === v ? 'active' : ''} onClick={() => update('proxy', v)}>{label}</button>
              ))}
            </div>
            {form.proxy === 'custom' && (
              <input
                value={form.customProxy}
                onChange={(e) => update('customProxy', e.target.value.trim())}
                placeholder="http://127.0.0.1:port"
                spellCheck={false}
              />
            )}
            <div className="field-hint">跟随系统自动读取 Windows 代理；自定义填写完整地址。</div>
          </div>

          <div className="field-row">
            <div className="field">
              <label><Globe2 size={13} /> 价格区域</label>
              <select value={form.cc} onChange={(e) => update('cc', e.target.value)}>
                <option value="CN">中国大陆 (CNY)</option>
                <option value="US">美国 (USD)</option>
                <option value="HK">中国香港 (HKD)</option>
                <option value="TW">中国台湾 (TWD)</option>
                <option value="JP">日本 (JPY)</option>
                <option value="GB">英国 (GBP)</option>
              </select>
            </div>
            <div className="field">
              <label>游戏信息语言</label>
              <select value={form.lang} onChange={(e) => update('lang', e.target.value)}>
                <option value="schinese">简体中文</option>
                <option value="english">English</option>
                <option value="tchinese">繁體中文</option>
                <option value="japanese">日本語</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label>目标货币（换算显示）</label>
            <select value={form.targetCurrency || 'AUTO'} onChange={(e) => update('targetCurrency', e.target.value)}>
              <option value="AUTO">不换算 · 跟随价格区域</option>
              <option value="CNY">换算为人民币 (CNY)</option>
              <option value="HKD">换算为港币 (HKD)</option>
              <option value="USD">换算为美元 (USD)</option>
              <option value="TWD">换算为新台币 (TWD)</option>
              <option value="JPY">换算为日元 (JPY)</option>
              <option value="GBP">换算为英镑 (GBP)</option>
              <option value="EUR">换算为欧元 (EUR)</option>
              <option value="KRW">换算为韩元 (KRW)</option>
            </select>
            <div className="field-hint">如港区价换算为人民币，价格旁显示 ¥xx。汇率缓存 12 小时，离线用内置值。</div>
          </div>
        </section>

        <section className="settings-section glass">
          <div className="section-head"><Settings2 size={18} /><div><h2>软件更新</h2><p>检查并安装 Zephyr 新版本</p></div></div>
          <div className="field">
            <label><input type="checkbox" checked={form.autoCheckUpdates} onChange={(e) => update('autoCheckUpdates', e.target.checked)} /> 自动检查更新</label>
            <div className="field-hint">开启后，启动时及每 6 小时检查一次；不会自动下载，发现新版本后可手动下载并安装。</div>
          </div>
          <div className="field">
            <div className="field-hint">{updateStatus.message}{typeof updateStatus.percent === 'number' ? `（${updateStatus.percent}%）` : ''}</div>
            {updateStatus.state === 'downloading' && <progress max="100" value={updateStatus.percent || 0} />}
            <div className="input-row">
              <button className="inline-btn" onClick={checkUpdates} disabled={updateBusy || ['checking', 'downloading', 'installing'].includes(updateStatus.state)}>{updateBusy || updateStatus.state === 'checking' ? '正在处理…' : '检查更新'}</button>
              {updateStatus.state === 'available' && <button className="primary-btn" onClick={downloadUpdate} disabled={updateBusy}>下载并安装</button>}
            </div>
          </div>
        </section>

        <div className="save-bar">
          <button className="primary-btn" onClick={save} disabled={saving}>
            {saving ? '保存中…' : saved ? <><Check size={16} /> 已保存</> : '保存设置'}
          </button>
          <span className="save-hint">{saveError || '代理设置即时生效'}</span>
        </div>
      </div>
    </div>
  )
}
