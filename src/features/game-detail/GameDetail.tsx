import { useEffect, useState } from 'react'
import { X, ExternalLink, ThumbsUp, Heart, HeartOff } from 'lucide-react'
import type { AppDetails, Reviews } from '../../types'
import { convertPrice, formatConverted, formatPriceLabel, reviewTier } from '../../lib/format'
import { urls } from '../../lib/config'
import { GameMedia } from './components/GameMedia'
import { GameInfo } from './components/GameInfo'

interface Props {
  appid: number
  detail: AppDetails | null
  reviews: Reviews | null
  userTags: string[]
  showMedia: boolean
  targetCurrency: string
  rates: Record<string, number> | null
  inWishlist: boolean
  onToggleWishlist: () => void
  onClose: () => void
}

export function GameDetail({ appid, detail, reviews, userTags, showMedia, targetCurrency, rates, inWishlist, onToggleWishlist, onClose }: Props) {
  const converted = convertPrice(detail?.price ?? null, targetCurrency, rates)
  const [heroLoaded, setHeroLoaded] = useState(false)
  useEffect(() => { setHeroLoaded(false) }, [detail?.headerImage])

  const openStore = () => window.steamVault.openExternal(urls.storePage(appid))
  const review = reviewTier(reviews?.percent ?? null, reviews?.reviewScoreDesc)

  return (
    <div className="detail-backdrop" onClick={onClose}>
      <div className="detail-panel glass" onClick={(e) => e.stopPropagation()}>
        <button className="detail-close" onClick={onClose} title="关闭"><X size={20} /></button>

        {detail ? (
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
                </div>
              </div>
            </div>

            <div className="detail-scroll">
              <div className="detail-toprow">
                <div className="detail-price-block">
                  {detail.price?.discount ? (
                    <>
                      <span className="price-original">{formatPriceLabel(detail.price, 'initial')}</span>
                      <span className="price-discount">-{detail.price.discount}%</span>
                      <span className="price-final">{formatPriceLabel(detail.price, 'final')}</span>
                    </>
                  ) : (
                    <span className="price-final">{detail.price ? formatPriceLabel(detail.price, 'final') : '价格暂不可用'}</span>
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
        ) : (
          <div className="detail-loading"><p>游戏信息暂不可用</p></div>
        )}
      </div>
    </div>
  )
}
