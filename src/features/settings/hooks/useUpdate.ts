import { useEffect, useRef, useState } from 'react'
import type { UpdateStatus } from '../../../types'

const BUSY_STATES = ['checking', 'downloading', 'installing']

export function useUpdate() {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle', message: '尚未检查更新' })
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)
  // A ref lock avoids the stale-closure window where two clicks both see busy === false.
  const busyRef = useRef(false)

  useEffect(() => {
    mounted.current = true
    window.steamVault.getUpdateStatus().then(res => {
      if (mounted.current && res.ok && res.data) setStatus(res.data)
    })
    const unsubscribe = window.steamVault.onUpdateStatus(next => {
      if (mounted.current) setStatus(next)
    })
    return () => {
      mounted.current = false
      unsubscribe()
    }
  }, [])

  const run = async (action: () => Promise<{ ok: boolean; data?: UpdateStatus; error?: string }>, fallback: string) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      const res = await action()
      if (!mounted.current) return
      if (!res.ok) setStatus({ state: 'error', message: res.error || fallback })
      else if (res.data) setStatus(res.data)
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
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
