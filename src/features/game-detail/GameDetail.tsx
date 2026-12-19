import { useEffect, useState } from 'react'
import { X, Loader2, ExternalLink, ThumbsUp, Heart, HeartOff } from 'lucide-react'
import type { AppDetails, Reviews } from '../../types'
import { convertPrice, formatConverted, reviewTier } from '../../lib/format'
import { urls } from '../../lib/config'
import { GameMedia } from './components/GameMedia'
import { GameInfo } from './components/GameInfo'

interface Props {
  appid: number
  detail: AppDetails | null
  reviews: Reviews | null
  reviewsLoading: boolean
  userTags: string[]
  loading: boolean
  showMedia: boolean
  targetCurrency: string
  rates: Record<string, number> | null
  inWishlist: boolean
  onToggleWishlist: () => void
  onClose: () => void
}

export function GameDetail({ appid, detail, reviews, reviewsLoading, userTags, loading, showMedia, targetCurrency, rates, inWishlist, onToggleWishlist, onClose }: Props) {
  const converted = convertPrice(detail?.price ?? null, targetCurrency, rates)
  const [heroLoaded, setHeroLoaded] = useState(false)
  useEffect(() => { setHeroLoaded(false) }, [detail?.headerImage])

  const openStore = () => window.steamVault.openExternal(urls.storePage(appid))
  const review = reviewsLoading && !reviews
    ? { label: '读取评价中', tone: 'unknown' as const }
    : reviewTier(reviews?.percent ?? null, reviews?.reviewScoreDesc)

  return (
    <div className="detail-backdrop" onClick={onClose}>
      <div className="detail-panel glass" onClick={(e) => e.stopPropagation()}>
        <button className="detail-close" onClick={onClose} title="关闭"><X size={20} /></button>

        {loading && !detail && (
          <div className="detail-loading">
            <Loader2 size={32} className="spin" />
            <p>正在载入游戏信息…</p>
          </div>
        )}

        {detail && (
          <>
            <div className="detail-hero">
              {detail.headerImage ? (
                <>
                  <div className="detail-cover-placeholder" />
                  <img
                    key={detail.headerImage}
                    src={detail.headerImage}
                    alt={detail.name}
                    className={`detail-cover ${heroLoaded ? 'ready' : ''}`}
                    onLoad={() => setHeroLoaded(true)}
                  />
                </>
              ) : (
                <div className="detail-cover-placeholder" />
              )}
              <div className="detail-hero-fade" />
              <div className="detail-hero-content">
                <h1>{detail.name}</h1>
                <div className="detail-hero-meta">
                  <span className="reviews-chip">
                    <ThumbsUp size={14} /> {review.label}
                  </span>
                  {reviews && reviews.totalReviews > 0 && (
                    <span className="reviews-count">{reviews.totalReviews.toLocaleString()} 篇评价</span>
                  )}
                  {reviewsLoading && <span className="detail-inline-loading"><Loader2 size={12} className="spin" /> 正在读取评价…</span>}
                  {loading && <span className="detail-inline-loading"><Loader2 size={12} className="spin" /> 载入详情…</span>}
                </div>
              </div>
            </div>

            <div className="detail-scroll">
              <div className="detail-toprow">
                <div className="detail-price-block">
                  {detail.price?.discount ? (
                    <>
                      <span className="price-original">{detail.price.initialFormatted}</span>
                      <span className="price-discount">-{detail.price.discount}%</span>
                      <span className="price-final">{detail.price.finalFormatted}</span>
                    </>
                  ) : (
                    <span className="price-final">{detail.price?.finalFormatted || '价格暂不可用'}</span>
                  )}
                  {converted && <span className="price-converted-inline">{formatConverted(converted)}</span>}
                </div>
                <div className="detail-actions">
                  <button
                    className={`detail-wish ${inWishlist ? 'active' : ''}`}
                    onClick={onToggleWishlist}
                    title={inWishlist ? '在 Steam 官方页移除愿望单（需已登录）' : '在 Steam 官方页加入愿望单（需已登录）'}
                  >
                    {inWishlist ? <HeartOff size={15} /> : <Heart size={15} />}
                    {inWishlist ? '已在愿望单 · 移除' : '加入愿望单'}
                    <ExternalLink size={12} />
                  </button>
                  <button className="store-link" onClick={openStore}>
                    在 Steam 中查看 <ExternalLink size={14} />
                  </button>
                </div>
              </div>

              <GameInfo detail={detail} userTags={userTags} />
              <GameMedia detail={detail} showMedia={showMedia} />
            </div>
          </>
        )}

        {!loading && !detail && (
          <div className="detail-loading"><p>无法载入游戏信息，请检查网络后重试</p></div>
        )}
      </div>
    </div>
  )
}
