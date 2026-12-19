import { useEffect, useState } from 'react'
import type { UpdateStatus } from '../../../types'

const BUSY_STATES = ['checking', 'downloading', 'installing']

export function useUpdate() {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle', message: '尚未检查更新' })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    window.steamVault.getUpdateStatus().then(res => {
      if (active && res.ok && res.data) setStatus(res.data)
    })
    const unsubscribe = window.steamVault.onUpdateStatus(next => {
      if (active) setStatus(next)
    })
    return () => { active = false; unsubscribe() }
  }, [])

  const run = async (action: () => Promise<{ ok: boolean; data?: UpdateStatus; error?: string }>, fallback: string) => {
    if (busy) return
    setBusy(true)
    try {
      const res = await action()
      if (!res.ok) setStatus({ state: 'error', message: res.error || fallback })
      else if (res.data) setStatus(res.data)
    } finally {
      setBusy(false)
    }
  }

  return {
    status,
    busy,
    locked: busy || BUSY_STATES.includes(status.state),
    check: () => run(() => window.steamVault.checkForUpdates(), '检查失败'),
    download: () => run(() => window.steamVault.downloadUpdate(), '下载失败'),
  }
}
