import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, Gamepad2, Loader2, Star, Monitor, Apple, Terminal, Heart, ExternalLink, Trash2, RefreshCw, Tag } from 'lucide-react'
import type { SearchItem, AppDetails, Reviews, WishlistItem, DiscoverItem } from '../types'
import { formatPrice, convertPrice, formatConverted, scoreGrade } from '../lib/format'
import { urls, FALLBACK_DISCOVER } from '../lib/config'
import { GameDetail } from './GameDetail'

interface Props {
  view: 'search' | 'wishlist'
  onViewChange: (v: 'search' | 'wishlist') => void
  onWishlistCount: (n: number) => void
  cc: string
  lang: string
  showMedia: boolean
  targetCurrency: string
  rates: Record<string, number> | null
}

/** 洗牌抽批：热销/特惠均衡取样。seed 在组件挂载时随机生成一次，每次启动应用自然换一批，无交互按钮。 */
function pickBatch(pool: DiscoverItem[], n: number, seed: number): DiscoverItem[] {
  let s = seed >>> 0
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  const shuffle = <T,>(a: T[]): T[] => {
    const arr = [...a]
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }
  // 兜底热词无来源标签，直接洗牌
  if (!pool.some((d) => d.tag)) return shuffle(pool).slice(0, n)
  const groups = new Map<string, DiscoverItem[]>()
  for (const d of pool) {
    const g = groups.get(d.tag) || []
    g.push(d)
    groups.set(d.tag, g)
  }
  const lanes = [...groups.values()].map(shuffle)
  const out: DiscoverItem[] = []
  for (let i = 0; out.length < n; i++) {
    let added = false
    for (const lane of lanes) {
      if (i < lane.length && out.length < n) { out.push(lane[i]); added = true }
    }
    if (!added) break
  }
  return out
}

type CardItem = {
  appid: number
  name: string
  image: string
  price: SearchItem['price']
  percent?: number | null
  metascore?: number | null
  platforms: Record<string, boolean>
}

export function StoreView({ view, onViewChange, onWishlistCount, cc, lang, showMedia, targetCurrency, rates }: Props) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<SearchItem[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')
  const [detailAppid, setDetailAppid] = useState<number | null>(null)
  const [detail, setDetail] = useState<AppDetails | null>(null)
  const [detailSeed, setDetailSeed] = useState<AppDetails | null>(null)
  const [reviews, setReviews] = useState<Reviews | null>(null)
  const [userTags, setUserTags] = useState<string[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const reqId = useRef(0)
  const detailReqId = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const [wishlist, setWishlist] = useState<WishlistItem[]>([])
  const [wishLoading, setWishLoading] = useState(false)
  const [wishDiscountOnly, setWishDiscountOnly] = useState(false)
  // 探索区安静呈现：后台拉一次，失败回退固定热词；seed 挂载时随机定，每次启动自然换一批
  const [discoverPool, setDiscoverPool] = useState<DiscoverItem[]>(FALLBACK_DISCOVER)
  const discoverSeed = useRef((Math.random() * 0xffffffff) >>> 0)
  const wishIds = useMemo(() => new Set(wishlist.map((w) => w.appid)), [wishlist])
  const discountedWishlist = useMemo(
    () => wishlist.filter((w) => (w.price?.discount ?? 0) > 0),
    [wishlist]
  )
  const shownWishlist = wishDiscountOnly ? discountedWishlist : wishlist

  // 加载账号真实愿望单（公开数据，无需登录）
  const loadWishlist = useCallback(async (force = false) => {
    setWishLoading(true)
    const res = await window.steamVault.getWishlist(force)
    setWishLoading(false)
    if (res.ok && res.data) {
      setWishlist(res.data)
      onWishlistCount(res.data.length)
    }
    return res
  }, [onWishlistCount])
  useEffect(() => { loadWishlist(false) }, [loadWishlist])

  // 探索池：独立异步请求，不阻塞搜索。失败静默保留兜底热词。
  useEffect(() => {
    let alive = true
    window.steamVault.getDiscover(cc, lang).then((res) => {
      if (alive && res.ok && res.data && res.data.length) setDiscoverPool(res.data)
    }).catch(() => {})
    return () => { alive = false }
  }, [cc, lang])

  const discoverBatch = useMemo(
    () => pickBatch(discoverPool, 7, discoverSeed.current),
    [discoverPool]
  )

  // 加入/移除都跳游戏详情页，由用户在 Steam 登录态下点官方按钮完成写入。
  // 不走 wishlist/add|remove 直链：add 会被 302 到主域名、remove 已被 Steam 废弃（GET 返回拒绝访问）。
  const toggleWish = useCallback((item: CardItem, _isIn: boolean) => {
    window.steamVault.openExternal(urls.storePage(item.appid))
  }, [])

  const search = useCallback(async (term: string) => {
    const q = term.trim()
    if (!q) {
      setItems([])
      setSearched(false)
      return
    }
    onViewChange('search')
    const id = ++reqId.current
    setLoading(true)
    setSearched(true)
    setError('')
    const res = await window.steamVault.searchStore(q, cc, lang)
    if (id !== reqId.current) return
    setLoading(false)
    if (res.ok && res.data) {
      setItems(res.data.items)
      if (res.data.items.length === 0) setError(`没有找到与「${q}」相关的游戏`)
    } else {
      setItems([])
      setError(res.error || '搜索失败，请检查网络或代理设置')
    }
  }, [cc, lang, onViewChange])

  useEffect(() => {
    const t = setTimeout(() => { if (query) search(query) }, 450)
    return () => clearTimeout(t)
  }, [query, search])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const openDetail = useCallback(async (appid: number, seed?: CardItem, seedHasHeader = false) => {
    const id = ++detailReqId.current
    const seedHeader = seedHasHeader && seed ? seed.image : ''
    setDetailAppid(appid)
    setDetail(null)
    setDetailSeed(seed ? seedToDetails(appid, seed, seedHasHeader) : null)
    setReviews(null)
    setUserTags([])
    setDetailLoading(true)

    // 提前并行预热真实 header 图，等 appdetails 返回时浏览器通常已缓存，避免二次闪切。
    const preload = new Image()
    preload.src = urls.headerImage(appid)

    // 详情主体先出：不再等评价/标签，网络慢时也能立刻看到封面与文本 meta。
    const dRes = await window.steamVault.getAppDetails(appid, showMedia)
    if (id !== detailReqId.current) return
    setDetailLoading(false)
    if (dRes.ok && dRes.data) {
      const d = dRes.data
      // appdetails 偶尔缺 header_image：保留已有封面，别让详情封面突然变空
      setDetail(d.headerImage || !seedHeader ? d : { ...d, headerImage: seedHeader })
    }

    // 评价与标签异步补齐，失败不影响主体内容。
    const mRes = await window.steamVault.getStoreMeta(appid)
    if (id !== detailReqId.current) return
    if (mRes.ok && mRes.data) {
      setReviews(mRes.data.reviews)
      setUserTags(mRes.data.tags)
    }
  }, [showMedia])

  const closeDetail = useCallback(() => {
    detailReqId.current++
    setDetailAppid(null)
    setDetail(null)
    setDetailSeed(null)
    setReviews(null)
    setUserTags([])
  }, [])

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
              {query && !loading && <button className="clear-btn" onClick={() => { setQuery(''); setItems([]); setSearched(false); inputRef.current?.focus() }}>×</button>}
            </div>
            {!query && (
              <div className="trending">
                <span>发现</span>
                {discoverBatch.map((d) => (
                  <button
                    key={d.appid || d.name}
                    className="discover-chip"
                    title={d.tag ? `${d.tag} · 点击查看详情` : '点击检索'}
                    onClick={() => {
                      if (d.appid) openDetail(d.appid, { appid: d.appid, name: d.name, image: d.image, price: null, platforms: {} }, !!d.image)
                      else { setQuery(d.name); search(d.name) }
                    }}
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
            {error && <div className="empty-state"><div className="empty-emoji">🔍</div><p>{error}</p></div>}
            {!searched && !error && (
              <div className="empty-state welcome">
                <div className="empty-emoji">⌕</div>
                <p>输入游戏名称开始检索</p>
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
                {wishLoading
                  ? '正在读取账号愿望单…'
                  : wishDiscountOnly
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
          detail={detail ?? detailSeed}
          reviews={reviews}
          userTags={userTags}
          loading={detailLoading}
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

/** 用搜索结果里的现成字段先撑起详情骨架，避免等网络时出现空白 loading。 */
function seedToDetails(appid: number, item: CardItem, seedHasHeader = false): AppDetails {
  return {
    appid,
    name: item.name,
    type: 'game',
    // 搜索结果是胶囊缩略图，和详情 header 不同图 → 置空避免闪切；
    // 愿望单卡片本身就是 header 大图 → 复用它，封面立刻可见，不等 appdetails。
    headerImage: seedHasHeader ? item.image : '',
    capsuleImage: '',
    shortDescription: '',
    developers: [],
    publishers: [],
    releaseDate: '',
    price: item.price
      ? {
          currency: item.price.currency,
          initial: item.price.initial,
          final: item.price.final,
          discount: item.price.discount,
          initialFormatted: item.price.initialFormatted || '',
          finalFormatted: item.price.finalFormatted || '',
        }
      : null,
    categories: [],
    genres: [],
    screenshots: [],
    movies: [],
    achievementsTotal: 0,
    achievementsHighlighted: [],
    metascore: item.metascore ?? null,
    platforms: item.platforms || {},
    contentDescriptors: [],
  }
}

const GameCard = memo(function GameCard({ item, targetCurrency, rates, inWishlist, onToggleWish, onOpen, seedHasHeader, removable }: {
  item: CardItem; targetCurrency: string; rates: Record<string, number> | null;
  inWishlist: boolean;
  onToggleWish: (item: CardItem, isIn: boolean) => void;
  onOpen: (appid: number, seed?: CardItem, seedHasHeader?: boolean) => void;
  seedHasHeader?: boolean; removable?: boolean
}) {
  const price = item.price
  const hasDiscount = !!price && price.discount > 0
  const isFree = !!price && price.final === 0 && price.initial === 0
  const converted = convertPrice(price, targetCurrency, rates)
  const finalLabel = price?.finalFormatted || (isFree ? '免费' : formatPrice(price))
  const initialLabel = price?.initialFormatted
  const handleOpen = () => onOpen(item.appid, item, seedHasHeader)
  const handleWish = () => onToggleWish(item, inWishlist)
  return (
    <div className="game-card glass" onClick={handleOpen} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleOpen() }}>
      <div className="card-cover">
        {item.image ? (
          <img src={item.image} alt={item.name} loading="lazy" />
        ) : (
          <div className="cover-fallback"><Gamepad2 size={28} /></div>
        )}
        <div className="card-cover-overlay" />
        {hasDiscount && (
          <div className="discount-corner">
            <span>-{price!.discount}%</span>
          </div>
        )}
        <button
          className={`card-wish ${inWishlist ? 'active' : ''}`}
          onClick={(e) => { e.stopPropagation(); handleWish() }}
          title={inWishlist ? '在 Steam 页面移除（需登录）' : '在 Steam 页面加入（需登录）'}
        >
          <Heart size={16} fill={inWishlist ? 'currentColor' : 'none'} />
        </button>
        {removable && (
          <button className="card-remove" onClick={(e) => { e.stopPropagation(); handleWish() }} title="在 Steam 页面移除（需登录）">
            <Trash2 size={14} />
          </button>
        )}
        <div className="platforms">
          {item.platforms?.windows && <Monitor size={13} />}
          {item.platforms?.mac && <Apple size={13} />}
          {item.platforms?.linux && <Terminal size={13} />}
        </div>
      </div>
      <div className="card-body">
        <div className="card-title-row">
          <h3 title={item.name}>{item.name}</h3>
          <span className="card-score">
            {item.percent != null && item.percent > 0 ? (
              <span className={`meta-score grade-${scoreGrade(item.percent)}`}>
                <Star size={12} fill="currentColor" /> {item.percent}%
              </span>
            ) : item.metascore != null && item.metascore > 0 ? (
              <span className={`meta-score grade-${scoreGrade(item.metascore)}`}>
                <Star size={12} fill="currentColor" /> {item.metascore}
              </span>
            ) : null}
          </span>
        </div>
        <div className="card-meta-row">
          <span className={`price ${hasDiscount ? 'discounted' : ''}`}>
            {hasDiscount && initialLabel && <span className="price-initial">{initialLabel}</span>}
            <span>{finalLabel}</span>
            {converted && <small className="price-converted">{formatConverted(converted)}</small>}
          </span>
        </div>
      </div>
    </div>
  )
})
