import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, Loader2, ExternalLink, RefreshCw, Tag } from 'lucide-react'
import type { DiscoverItem } from '../../types'
import { useWishlist } from './hooks/useWishlist'
import { useStoreSearch } from './hooks/useStoreSearch'
import { useGameDetails } from './hooks/useGameDetails'
import { GameCard } from './components/GameCard'
import type { CardItem } from './components/GameCard'
import { pickBatch } from './utils/discover'
import { pickWelcomeHint } from './utils/welcomeHint'
import { urls } from '../../lib/config'
import { GameDetail } from '../game-detail/GameDetail'

interface Props {
  view: 'search' | 'wishlist'
  onViewChange: (v: 'search' | 'wishlist') => void
  onWishlistCount: (n: number) => void
  cc: string
  lang: string
  showMedia: boolean
  targetCurrency: string
  rates: Record<string, number> | null
  shortcutDisabled: boolean
}

export function StoreView({ view, onViewChange, onWishlistCount, cc, lang, showMedia, targetCurrency, rates, shortcutDisabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [wishDiscountOnly, setWishDiscountOnly] = useState(false)
  const [discoverPool, setDiscoverPool] = useState<DiscoverItem[]>([])
  const [discoverState, setDiscoverState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [discoverDetail, setDiscoverDetail] = useState('')
  const discoverSeed = useRef((Math.random() * 0xffffffff) >>> 0)
  const discoverRequestId = useRef(0)
  const [welcomeHint] = useState(() => pickWelcomeHint())
  const { wishlist, wishLoading, loadWishlist } = useWishlist(onWishlistCount)
  const wishIds = useMemo(() => new Set(wishlist.map((w) => w.appid)), [wishlist])
  const discountedWishlist = useMemo(
    () => wishlist.filter((w) => (w.price?.discount ?? 0) > 0),
    [wishlist]
  )
  const shownWishlist = wishDiscountOnly ? discountedWishlist : wishlist

  const loadDiscover = useCallback(async () => {
    const id = ++discoverRequestId.current
    setDiscoverState('loading')
    setDiscoverDetail('')
    try {
      const res = await window.steamVault.getDiscover(cc, lang)
      if (id !== discoverRequestId.current) return
      if (res.ok && res.data && res.data.length) {
        setDiscoverPool(res.data)
        setDiscoverState('ready')
      } else {
        setDiscoverPool([])
        setDiscoverDetail(res.error || '')
        setDiscoverState('error')
      }
    } catch (error) {
      if (id !== discoverRequestId.current) return
      setDiscoverPool([])
      setDiscoverDetail(error instanceof Error ? error.message : '')
      setDiscoverState('error')
    }
  }, [cc, lang])

  useEffect(() => {
    void loadDiscover()
    return () => { discoverRequestId.current++ }
  }, [loadDiscover])

  useEffect(() => {
    const onFocus = () => { if (discoverState === 'error') void loadDiscover() }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [discoverState, loadDiscover])

  const discoverBatch = useMemo(
    () => pickBatch(discoverPool, 7, discoverSeed.current),
    [discoverPool]
  )

  const toggleWish = useCallback((item: CardItem, _isIn: boolean) => {
    window.steamVault.openExternal(urls.storePage(item.appid))
  }, [])

  const { query, setQuery, items, loading, searched, error, search, clearSearch } = useStoreSearch(cc, lang, onViewChange)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const { detailAppid, detail, reviews, userTags, openDetail, closeDetail } = useGameDetails(showMedia)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (shortcutDisabled || e.altKey || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return
      e.preventDefault()
      if (detailAppid !== null) closeDetail()
      if (view !== 'search') onViewChange('search')
      requestAnimationFrame(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcutDisabled, detailAppid, closeDetail, view, onViewChange])

  const openOfficialWishlist = () => window.steamVault.openExternal(urls.officialWishlist())

  return (
    <div className="view store-view">
      {view === 'search' ? (
        <>
          <div className="search-wrap">
            <div className={`search-box ${loading ? 'loading' : ''}`}>
              <Search size={20} className="search-icon" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') search(query) }}
                placeholder="搜索游戏…"
                spellCheck={false}
              />
              {loading && <Loader2 size={18} className="spin search-spinner" />}
              {!query && !loading && <kbd className="search-kbd" title="按 Ctrl K 快速聚焦搜索">Ctrl K</kbd>}
              {query && !loading && <button className="clear-btn" onClick={() => { clearSearch(); inputRef.current?.focus() }}>×</button>}
            </div>
            {!query && (
              <div className="trending">
                <span>发现</span>
                {discoverState === 'loading' && <span className="discover-status">正在获取…</span>}
                {discoverState === 'error' && (
                  <>
                    <span className="discover-status" title={discoverDetail || undefined}>暂时取不到，检查网络或代理</span>
                    <button className="discover-retry" onClick={() => void loadDiscover()}>重试</button>
                  </>
                )}
                {discoverState === 'ready' && discoverBatch.map((d) => (
                  <button
                    key={d.appid || d.name}
                    className="discover-chip"
                    title={d.tag ? `${d.tag} · 点击查看详情` : '点击检索'}
                    onClick={() => openDetail(d.appid, { appid: d.appid, name: d.name, image: d.image, price: null, platforms: {} }, !!d.image)}
                  >
                    {d.image && <img src={d.image} alt="" loading="lazy" />}
                    <span className="discover-name">{d.name}</span>
                    {d.tag && <em>{d.tag}</em>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="results-area">
            {error && (
              <div className="empty-state">
                <div className="empty-emoji">🔍</div>
                <p title={error.detail || undefined}>{error.message}</p>
                {error.kind === 'network' && (
                  <button className="retry-btn" onClick={() => void search(query)}>重试</button>
                )}
              </div>
            )}
            {!searched && !error && (
              <div className="empty-state welcome">
                <div className="empty-emoji">⌕</div>
                <p>{welcomeHint}</p>
              </div>
            )}
            {items.length > 0 && (
              <div className="game-grid">
                {items.map((g) => (
                  <GameCard
                    key={g.appid}
                    item={g}
                    targetCurrency={targetCurrency}
                    rates={rates}
                    inWishlist={wishIds.has(g.appid)}
                    onToggleWish={toggleWish}
                    onOpen={openDetail}
                    seedHasHeader={false}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="wishlist-view">
          <div className="wishlist-toolbar">
            <span className="wishlist-hint">
              Steam 账号愿望单 · {wishlist.length} 款
              {discountedWishlist.length > 0 && ` · ${discountedWishlist.length} 款折扣中`}
              {' · 在 Steam 中加/移除后点刷新同步'}
            </span>
            <div className="wishlist-tools">
              <button
                className={`wishlist-filter ${wishDiscountOnly ? 'active' : ''}`}
                onClick={() => setWishDiscountOnly((v) => !v)}
                title="只看正在打折的游戏"
              >
                <Tag size={13} /> 折扣中
              </button>
              <button className="wishlist-refresh" onClick={() => loadWishlist(true)} disabled={wishLoading} title="从 Steam 重新拉取账号愿望单">
                <RefreshCw size={13} className={wishLoading ? 'spin' : ''} /> 刷新
              </button>
              <button className="wishlist-official" onClick={openOfficialWishlist} title="在浏览器打开 Steam 官方愿望单（需登录）">
                在 Steam 查看 <ExternalLink size={13} />
              </button>
            </div>
          </div>
          {shownWishlist.length === 0 ? (
            <div className="empty-state">
              <div className="empty-emoji">♡</div>
              <p>
                {wishDiscountOnly
                  ? '当前愿望单没有正在打折的游戏'
                  : '账号愿望单为空，或愿望单设为私密'}
              </p>
              {wishDiscountOnly ? (
                <button className="wishlist-go-search" onClick={() => setWishDiscountOnly(false)}>显示全部</button>
              ) : (
                <button className="wishlist-go-search" onClick={() => onViewChange('search')}>去搜索游戏</button>
              )}
            </div>
          ) : (
            <div className="game-grid">
              {shownWishlist.map((w) => (
                <GameCard
                  key={w.appid}
                  item={w}
                  targetCurrency={targetCurrency}
                  rates={rates}
                  inWishlist
                  onToggleWish={toggleWish}
                  onOpen={openDetail}
                  seedHasHeader
                  removable
                />
              ))}
            </div>
          )}
        </div>
      )}

      {detailAppid !== null && (
        <GameDetail
          appid={detailAppid}
          detail={detail}
          reviews={reviews}
          userTags={userTags}
          showMedia={showMedia}
          targetCurrency={targetCurrency}
          rates={rates}
          inWishlist={wishIds.has(detailAppid)}
          onToggleWishlist={() => toggleWish({ appid: detailAppid } as CardItem, wishIds.has(detailAppid))}
          onClose={closeDetail}
        />
      )}
    </div>
  )
}
