import { useState } from 'react'
import { X } from 'lucide-react'
import { useUpdate } from '../hooks/useUpdate'

/** Non-intrusive update suggestion in the top bar; never downloads without consent. */
export function UpdatePrompt() {
  const { status, busy, locked, download } = useUpdate()
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  if (status.state === 'downloading' || status.state === 'installing') {
    const label = status.state === 'installing'
      ? '正在安装…'
      : `更新中 ${status.percent ?? 0}%`
    return <span className="topbar-update busy" role="status">{label}</span>
  }

  const version = status.state === 'available' ? status.version : undefined
  if (!version || version === dismissedVersion) return null

  return (
    <div className="update-prompt-wrap">
      <button
        className="topbar-update"
        onClick={() => setOpen((v) => !v)}
        title="发现新版本"
        aria-label={`发现新版本 v${version}`}
      >
        <span className="update-dot" />
        v{version} 可用
      </button>
      {open && (
        <div className="update-popover glass">
          <button className="update-popover-close" onClick={() => setOpen(false)} aria-label="关闭">
            <X size={14} />
          </button>
          <strong>发现新版本 v{version}</strong>
          <p>是否现在更新？不会自动下载或安装。</p>
          <div className="update-popover-actions">
            <button
              className="primary-btn"
              disabled={busy || locked}
              onClick={() => { setOpen(false); void download() }}
            >
              下载并安装
            </button>
            <button
              className="inline-btn"
              onClick={() => { setDismissedVersion(version); setOpen(false) }}
            >
              暂不更新
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
