import { useCallback, useEffect, useRef, useState } from 'react'
import type { WishlistItem } from '../../../types'

export function useWishlist(onWishlistCount: (count: number) => void) {
  const [wishlist, setWishlist] = useState<WishlistItem[]>([])
  const [wishLoading, setWishLoading] = useState(false)
  const requestId = useRef(0)
  const mounted = useRef(true)

  const loadWishlist = useCallback(async (force = false) => {
    const id = ++requestId.current
    setWishLoading(true)
    try {
      const result = await window.steamVault.getWishlist(force)
      if (!mounted.current || id !== requestId.current) return result
      if (result.ok && result.data) {
        setWishlist(result.data)
        onWishlistCount(result.data.length)
      }
      return result
    } catch (error) {
      if (mounted.current && id === requestId.current) {
        return { ok: false as const, error: error instanceof Error ? error.message : String(error) }
      }
      return { ok: false as const, error: '愿望单请求已过期' }
    } finally {
      if (mounted.current && id === requestId.current) setWishLoading(false)
    }
  }, [onWishlistCount])

  useEffect(() => {
    mounted.current = true
    void loadWishlist(false)
    return () => {
      mounted.current = false
      requestId.current++
    }
  }, [loadWishlist])

  return { wishlist, wishLoading, loadWishlist }
}
