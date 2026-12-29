import { useCallback, useEffect, useRef, useState } from 'react'
import type { SearchItem } from '../../../types'

export type SearchError = { kind: 'empty' | 'network'; message: string; detail?: string } | null

const NETWORK_ERROR_MESSAGE = '连接失败，请检查网络或代理'

export function useStoreSearch(cc: string, lang: string, onViewChange: (view: 'search' | 'wishlist') => void) {
  const [query, setQueryState] = useState('')
  const [items, setItems] = useState<SearchItem[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState<SearchError>(null)
  const requestId = useRef(0)

  const setQuery = useCallback((value: string) => {
    requestId.current++
    setLoading(false)
    setItems([])
    setSearched(false)
    setError(null)
    setQueryState(value)
  }, [])

  const clearSearch = useCallback(() => {
    requestId.current++
    setQueryState('')
    setItems([])
    setLoading(false)
    setSearched(false)
    setError(null)
  }, [])

  const search = useCallback(async (term: string) => {
    const normalized = term.trim()
    if (!normalized) {
      clearSearch()
      return
    }
    onViewChange('search')
    const id = ++requestId.current
    setLoading(true)
    setSearched(true)
    setError(null)
    try {
      const result = await window.steamVault.searchStore(normalized, cc, lang)
      if (id !== requestId.current) return
      if (result.ok && result.data) {
        setItems(result.data.items)
        if (result.data.items.length === 0) setError({ kind: 'empty', message: `没有找到与「${normalized}」相关的游戏` })
      } else {
        setItems([])
        setError({ kind: 'network', message: NETWORK_ERROR_MESSAGE, detail: result.error })
      }
    } catch (error) {
      if (id !== requestId.current) return
      setItems([])
      setError({
        kind: 'network',
        message: NETWORK_ERROR_MESSAGE,
        detail: error instanceof Error ? error.message : undefined,
      })
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [cc, lang, onViewChange, clearSearch])

  useEffect(() => {
    if (!query.trim()) return
    const timer = setTimeout(() => { void search(query) }, 220)
    return () => clearTimeout(timer)
  }, [query, search])

  return { query, setQuery, items, loading, searched, error, search, clearSearch }
}
