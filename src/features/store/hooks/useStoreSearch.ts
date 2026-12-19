import { useCallback, useEffect, useRef, useState } from 'react'
import type { SearchItem } from '../../../types'

export function useStoreSearch(cc: string, lang: string, onViewChange: (view: 'search' | 'wishlist') => void) {
  const [query, setQueryState] = useState('')
  const [items, setItems] = useState<SearchItem[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const setQuery = useCallback((value: string) => {
    requestId.current++
    setLoading(false)
    setItems([])
    setSearched(false)
    setError('')
    setQueryState(value)
  }, [])

  const clearSearch = useCallback(() => {
    requestId.current++
    setQueryState('')
    setItems([])
    setLoading(false)
    setSearched(false)
    setError('')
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
    setError('')
    try {
      const result = await window.steamVault.searchStore(normalized, cc, lang)
      if (id !== requestId.current) return
      if (result.ok && result.data) {
        setItems(result.data.items)
        if (result.data.items.length === 0) setError(`没有找到与「${normalized}」相关的游戏`)
      } else {
        setItems([])
        setError(result.error || '搜索失败，请检查网络或代理设置')
      }
    } catch (error) {
      if (id !== requestId.current) return
      setItems([])
      setError(error instanceof Error ? error.message : '搜索失败，请检查网络或代理设置')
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
